/**
 * Logik von Fliegenklatsche (rein, MG-046): ein Kuchen für alle, Klatschen schweben darüber.
 * Fliegen sitzen, fressen und werden mehr wert. Bewegt sich eine Klatsche in ihrer Nähe zu schnell,
 * fliegen sie auf und landen woanders. Wespen lassen sich nicht verscheuchen und stechen.
 */
import {
  MatchRules,
  SIGNAL_GRACE_S,
  clampToRadius,
  distance,
  nearestWithin,
  randomInCircle,
  type HighlightRule,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const FLIEGEN_RULES = {
  cakeRadius: 4.3,
  speed: 6.5,
  /** Ab diesem Tempo hören Fliegen die Klatsche, so weit ringsum. */
  loudSpeed: 3.2,
  hearing: 2,
  /** So lange Lärm (s) hält eine Fliege aus, bevor sie erschrickt. */
  nerveS: 0.13,
  /** Zeit zwischen Erschrecken und Auffliegen. */
  startleS: 0.12,
  hopS: 0.75,
  hitRadius: 0.62,
  swatS: 0.4,
  missS: 0.65,
  /** Ab so vielen Sekunden Fressen zählt eine Fliege 2, dann 4. */
  fatAt: [1.3, 3],
  worth: [1, 2, 4],
  /** Länger bleibt niemand sitzen. */
  sitS: 6,
  waspShare: 0.26,
  stungS: 2.6,
  stungFactor: 0.4,
  /** Tiere auf dem Kuchen: so viele mehr als Personen. */
  extra: 4,
} as const;

export interface Swatter {
  readonly slot: Slot;
  x: number;
  z: number;
  stickX: number;
  stickY: number;
  readyAt: number;
  swatAt: number;
  stungUntil: number;
}

export interface Insect {
  readonly id: number;
  readonly wasp: boolean;
  /** Woher und wohin sie gerade fliegt; gelandet ab `landAt`. */
  from: { readonly x: number; readonly z: number };
  x: number;
  z: number;
  landAt: number;
  leaveAt: number;
  /** Gefressene Zeit (s). */
  fed: number;
  /** Angesammelter Lärm (s); ebbt ab, wenn es leise wird. */
  alarm: number;
  startledAt: number | null;
}

export interface FliegenEvent {
  readonly type: 'swat' | 'miss' | 'sting' | 'startle';
  readonly x: number;
  readonly z: number;
  readonly slot?: Slot;
  readonly points?: number;
}

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'fett', min: 2, text: (name, n) => `${name} erwischt ${n} fette Brummer.` },
  { kind: 'top', stat: 'stich', min: 2, text: (name, n) => `${name} wird ${n}× gestochen.` },
  { kind: 'top', stat: 'laut', min: 8, text: (name, n) => `${name} verscheucht ${n} Fliegen.` },
];

/** Fressstufe 0–2. */
export function fatness(insect: Insect): 0 | 1 | 2 {
  const [medium, big] = FLIEGEN_RULES.fatAt;
  return insect.fed >= big ? 2 : insect.fed >= medium ? 1 : 0;
}

export class FliegenLogic extends MatchRules<'fett' | 'stich' | 'laut'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly swatters: Swatter[];
  readonly insects: Insect[] = [];
  /** Eben erschlagene Fliegen: Wer im selben Augenblick zuhaut, bekommt sie auch. */
  private squashed: { readonly insect: Insect; readonly at: number }[] = [];
  private serial = 0;
  private nextAt = 0.3;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.swatters = slots.map((slot, index) => {
      const x = ((index + 0.5) / slots.length - 0.5) * 6;
      return { slot, x, z: -2.4, stickX: 0, stickY: 0, readyAt: 0, swatAt: -1, stungUntil: 0 };
    });
  }

  swatter(slot: Slot): Swatter | undefined {
    return this.swatters.find((swatter) => swatter.slot === slot);
  }

  setStick(slot: Slot, x: number, y: number): void {
    const swatter = this.swatter(slot);
    if (!swatter) return;
    const scale = 1 / Math.max(1, Math.hypot(x, y));
    swatter.stickX = x * scale;
    swatter.stickY = y * scale;
  }

  speedOf(swatter: Swatter): number {
    const { speed, stungFactor } = FLIEGEN_RULES;
    const lame = this.clock.time < swatter.stungUntil ? stungFactor : 1;
    return Math.hypot(swatter.stickX, swatter.stickY) * speed * lame;
  }

  sits(insect: Insect): boolean {
    return this.clock.time >= insect.landAt;
  }

  swat(slot: Slot): FliegenEvent | null {
    const swatter = this.swatter(slot);
    const now = this.clock.time;
    const R = FLIEGEN_RULES;
    if (!swatter || this.finished || now < swatter.readyAt) return null;
    const { x, z } = swatter;
    this.squashed = this.squashed.filter((entry) => now - entry.at < SIGNAL_GRACE_S);
    const shared = this.squashed.map((entry) => entry.insect);
    const hit =
      nearestWithin(this.insects, swatter, R.hitRadius, (insect) => this.sits(insect)) ??
      nearestWithin(shared, swatter, R.hitRadius);
    swatter.swatAt = now;
    swatter.readyAt = now + (hit ? R.swatS : R.missS);
    // Der Knall erschreckt alle ringsum.
    for (const insect of this.insects) {
      if (insect !== hit && distance(insect, swatter) < R.hearing) this.startle(insect);
    }
    if (!hit) return { type: 'miss', x, z, slot };
    if (!shared.includes(hit)) this.insects.splice(this.insects.indexOf(hit), 1);
    if (hit.wasp) {
      swatter.stungUntil = now + R.stungS;
      this.tally.count(slot, 'stich');
      return { type: 'sting', x, z, slot };
    }
    if (!shared.includes(hit)) this.squashed.push({ insect: hit, at: now });
    const points = R.worth[fatness(hit)];
    this.board.add(slot, points);
    if (fatness(hit) === 2) this.tally.count(slot, 'fett');
    return { type: 'swat', x: hit.x, z: hit.z, slot, points };
  }

  step(dt: number): FliegenEvent[] {
    if (this.finished) return [];
    const events: FliegenEvent[] = [];
    const R = FLIEGEN_RULES;
    this.clock.tick(dt);
    const now = this.clock.time;
    for (const swatter of this.swatters) {
      const reach = this.speedOf(swatter) * dt;
      const length = Math.hypot(swatter.stickX, swatter.stickY) || 1;
      const x = swatter.x + (swatter.stickX / length) * reach;
      const z = swatter.z + (swatter.stickY / length) * reach;
      ({ x: swatter.x, z: swatter.z } = clampToRadius(x, z, R.cakeRadius));
      if (this.speedOf(swatter) <= R.loudSpeed) continue;
      for (const insect of this.insects) {
        if (distance(insect, swatter) > R.hearing || !this.sits(insect)) continue;
        insect.alarm += 2 * dt;
        if (insect.alarm < R.nerveS || !this.startle(insect)) continue;
        this.tally.count(swatter.slot, 'laut');
        events.push({ type: 'startle', x: insect.x, z: insect.z });
      }
    }
    for (const insect of [...this.insects]) this.live(insect, dt, now);
    if (now >= this.nextAt && this.insects.length < this.slots.length + R.extra) {
      this.nextAt = now + 0.35;
      this.arrive(now);
    }
    return events;
  }

  private startle(insect: Insect): boolean {
    if (insect.wasp || insect.startledAt !== null || !this.sits(insect)) return false;
    insect.startledAt = this.clock.time;
    return true;
  }

  private live(insect: Insect, dt: number, now: number): void {
    const R = FLIEGEN_RULES;
    if (now < insect.landAt) return;
    insect.fed += dt;
    insect.alarm = Math.max(0, insect.alarm - dt);
    if (insect.startledAt !== null && now >= insect.startledAt + R.startleS) {
      insect.from = { x: insect.x, z: insect.z };
      ({ x: insect.x, z: insect.z } = this.spot());
      insect.landAt = now + R.hopS;
      insect.startledAt = null;
      insect.alarm = 0;
    } else if (now >= insect.leaveAt) this.insects.splice(this.insects.indexOf(insect), 1);
  }

  private arrive(now: number): void {
    const R = FLIEGEN_RULES;
    const wasps = this.insects.filter((insect) => insect.wasp).length;
    const wasp = wasps < 2 && now > 3 && this.rng.next() < R.waspShare;
    const angle = this.rng.next() * Math.PI * 2;
    const from = { x: Math.cos(angle) * 9, z: Math.sin(angle) * 9 };
    const landAt = now + R.hopS;
    const leaveAt = landAt + R.sitS + this.rng.next() * 2;
    const life = { landAt, leaveAt, fed: 0, alarm: 0, startledAt: null };
    this.insects.push({ id: this.serial++, wasp, from, ...this.spot(), ...life });
  }

  /** Freier Platz auf dem Kuchen, möglichst mit Abstand zu den anderen. */
  private spot(): { x: number; z: number } {
    const { cakeRadius } = FLIEGEN_RULES;
    let best = randomInCircle(() => this.rng.next(), cakeRadius - 0.5);
    for (let tries = 0; tries < 6; tries++) {
      if (this.insects.every((insect) => distance(insect, best) > 1.3)) break;
      best = randomInCircle(() => this.rng.next(), cakeRadius - 0.5);
    }
    return best;
  }
}
