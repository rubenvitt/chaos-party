/**
 * Logik von Kissenburg (rein, MG-022): Runden auf einem Bett mit Kante. Ausholen macht langsam und
 * lädt den Wurf, das Kissen fliegt geradeaus und stößt, wen es trifft. Wer vom Bett fällt, ist bis
 * zur nächsten Runde draußen; die Letzten im Bett teilen sich den Rundensieg.
 */
import {
  MatchRules,
  bouncePucks,
  createShover,
  fallOut,
  insideBounds,
  isMoving,
  nearestWithin,
  polar,
  setWalkerStick,
  shove,
  stepShover,
  type Bounds,
  type HighlightRule,
  type Shover,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const KISSEN_RULES = {
  halfX: 5,
  halfZ: 3.4,
  speed: 4.3,
  chargeSpeed: 2.3,
  friction: 3.4,
  /** Voll ausgeholt nach `chargeS`; länger als `holdS` hält niemand das Kissen hoch. */
  chargeS: 0.75,
  holdS: 1.8,
  reloadS: 0.45,
  flight: { slow: 6, fast: 13, shortS: 0.3, longS: 0.65 },
  hitRadius: 0.75,
  push: { weak: 1.5, strong: 11 },
  featherS: 1.3,
  bodyRadius: 0.45,
  hitPoints: 1,
  /** So weit muss ausgeholt sein, damit ein Treffer zählt. */
  hitPower: 0.4,
  outPoints: 2,
  winPoints: 4,
  creditS: 1.6,
  roundS: 9,
  /** Zum Schluss jeder Runde wackelt das Bett: Das Laken rutscht zur Mitte weg. */
  shrinkFromS: 5,
  shrinkTo: 0.55,
  pauseS: 1.3,
} as const;

export interface Sleeper extends Shover {
  /** Seit wann ausgeholt wird (`null` = nicht). */
  chargeAt: number | null;
  readyAt: number;
  /** Bis dahin steckt die Figur in einer Federwolke. */
  featherUntil: number;
}

export interface Pillow {
  readonly id: number;
  readonly by: Slot;
  readonly power: number;
  readonly vx: number;
  readonly vz: number;
  readonly until: number;
  x: number;
  z: number;
}

export type KissenEvent =
  | { readonly type: 'round'; readonly round: number }
  | { readonly type: 'throw'; readonly pillow: Pillow }
  | { readonly type: 'gone'; readonly pillow: Pillow }
  | { readonly type: 'hit'; readonly pillow: Pillow; readonly who: Sleeper }
  | { readonly type: 'fall'; readonly who: Sleeper }
  | { readonly type: 'won'; readonly who: readonly Sleeper[] };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'bett', min: 2, text: (name, n) => `${name} bleibt ${n}× im Bett.` },
  { kind: 'top', stat: 'raus', min: 2, text: (name, n) => `${name} wirft ${n} aus dem Bett.` },
  { kind: 'top', stat: 'treffer', min: 5, text: (name, n) => `${name} landet ${n} Kissen.` },
  { kind: 'last', stat: 'bett', text: (name) => `${name} schläft als Letzter ein.` },
];

export class KissenLogic extends MatchRules<'bett' | 'raus' | 'treffer'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly sleepers: Sleeper[];
  readonly pillows: Pillow[] = [];
  round = 0;
  phase: 'pause' | 'fight' = 'pause';
  private phaseAt = 0;
  private phaseEnd = 0.2;
  private nextId = 1;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.sleepers = slots.map((slot) => {
      return { ...createShover(slot, 0, 0), chargeAt: null, readyAt: 0, featherUntil: 0 };
    });
    this.lineUp();
  }

  sleeper(slot: Slot): Sleeper | undefined {
    return this.sleepers.find((who) => who.slot === slot);
  }

  /** Noch im Bett? Draußen ist man bis zum Ende der Runde. */
  inBed(who: Sleeper): boolean {
    return who.outUntil === 0;
  }

  /** Anteil des Betts, auf dem man noch stehen kann (1 = ganz). */
  get size(): number {
    const { shrinkFromS, roundS, shrinkTo } = KISSEN_RULES;
    if (this.phase === 'pause') return 1;
    const p = (this.clock.time - this.phaseAt - shrinkFromS) / (roundS - shrinkFromS);
    return 1 - (1 - shrinkTo) * Math.max(0, Math.min(1, p));
  }

  get bed(): Bounds {
    const { halfX, halfZ } = KISSEN_RULES;
    return { kind: 'rect', halfX: halfX * this.size, halfZ: halfZ * this.size };
  }

  charge(who: Sleeper): number {
    if (who.chargeAt === null) return 0;
    return Math.min(1, (this.clock.time - who.chargeAt) / KISSEN_RULES.chargeS);
  }

  setStick(slot: Slot, x: number, y: number): void {
    const who = this.sleeper(slot);
    if (who) setWalkerStick(who, x, y);
  }

  windUp(slot: Slot): void {
    const who = this.sleeper(slot);
    const now = this.clock.time;
    if (!who || this.phase !== 'fight' || !this.inBed(who) || now < who.readyAt) return;
    who.chargeAt ??= now;
  }

  throwPillow(slot: Slot): KissenEvent | null {
    const who = this.sleeper(slot);
    if (!who || who.chargeAt === null) return null;
    const power = this.charge(who);
    const now = this.clock.time;
    who.chargeAt = null;
    who.readyAt = now + KISSEN_RULES.reloadS;
    const { slow, fast, shortS, longS } = KISSEN_RULES.flight;
    const speed = slow + (fast - slow) * power;
    const dir = { x: Math.sin(who.heading), z: Math.cos(who.heading) };
    const pillow: Pillow = {
      id: this.nextId++,
      by: slot,
      power,
      vx: dir.x * speed,
      vz: dir.z * speed,
      until: now + shortS + (longS - shortS) * power,
      x: who.x + dir.x * 0.6,
      z: who.z + dir.z * 0.6,
    };
    this.pillows.push(pillow);
    return { type: 'throw', pillow };
  }

  step(dt: number): KissenEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: KissenEvent[] = [];
    if (this.phase === 'pause') {
      if (now >= this.phaseEnd && this.clock.fitsBeforeEnd(2)) this.beginRound(now, events);
      return events;
    }
    const inBed = this.sleepers.filter((who) => this.inBed(who));
    for (const who of inBed) {
      if (who.chargeAt !== null && now - who.chargeAt > KISSEN_RULES.holdS) {
        const event = this.throwPillow(who.slot);
        if (event) events.push(event);
      }
      const { speed, chargeSpeed, friction } = KISSEN_RULES;
      stepShover(who, dt, now, { speed: who.chargeAt === null ? speed : chargeSpeed, friction });
      if (isMoving(who)) who.heading = Math.atan2(who.stickX, who.stickY);
    }
    bouncePucks(inBed, KISSEN_RULES.bodyRadius * 2, 0.3);
    this.fly(now, dt, events);
    for (const who of inBed) {
      if (!insideBounds(who.x, who.z, this.bed, -0.1)) this.tumble(who, now, events);
    }
    const left = this.sleepers.filter((who) => this.inBed(who));
    if (left.length <= 1 || now >= this.phaseEnd || this.clock.expired)
      this.endRound(left, now, events);
    return events;
  }

  private beginRound(now: number, events: KissenEvent[]): void {
    this.round++;
    this.phase = 'fight';
    this.phaseAt = now;
    this.phaseEnd = now + KISSEN_RULES.roundS;
    events.push({ type: 'round', round: this.round });
  }

  private endRound(left: readonly Sleeper[], now: number, events: KissenEvent[]): void {
    for (const pillow of this.pillows.splice(0)) events.push({ type: 'gone', pillow });
    // Bleiben mehrere übrig, teilen sie sich den Rundensieg.
    const share = Math.floor(KISSEN_RULES.winPoints / Math.max(1, left.length));
    for (const who of left) {
      this.board.add(who.slot, share);
      this.tally.count(who.slot, 'bett');
    }
    events.push({ type: 'won', who: left });
    this.phase = 'pause';
    this.phaseEnd = now + KISSEN_RULES.pauseS;
    if (this.clock.fitsBeforeEnd(KISSEN_RULES.pauseS)) this.lineUp();
  }

  /** Alle zurück ins Bett, jede Runde an einer anderen Ecke. */
  private lineUp(): void {
    const turn = this.rng.next() * Math.PI * 2;
    for (const [index, who] of this.sleepers.entries()) {
      const { x, z } = polar(turn + (index / this.sleepers.length) * Math.PI * 2, 2.3);
      Object.assign(who, { x: x * 1.2, z: z * 0.8, vx: 0, vz: 0, heading: Math.atan2(-x, -z) });
      Object.assign(who, { outUntil: 0, pushedBy: null, chargeAt: null, featherUntil: 0 });
    }
  }

  private fly(now: number, dt: number, events: KissenEvent[]): void {
    const { hitRadius, push, featherS, hitPoints, hitPower } = KISSEN_RULES;
    for (const pillow of [...this.pillows]) {
      pillow.x += pillow.vx * dt;
      pillow.z += pillow.vz * dt;
      const open = (who: Sleeper) => who.slot !== pillow.by && this.inBed(who);
      const who = nearestWithin(this.sleepers, pillow, hitRadius, open);
      if (!who && now < pillow.until) continue;
      this.pillows.splice(this.pillows.indexOf(pillow), 1);
      if (!who) {
        events.push({ type: 'gone', pillow });
        continue;
      }
      const speed = push.weak + (push.strong - push.weak) * pillow.power;
      shove(who, pillow.vx, pillow.vz, speed, pillow.by, now);
      who.chargeAt = null;
      who.featherUntil = now + featherS;
      if (pillow.power >= hitPower) {
        this.board.add(pillow.by, hitPoints);
        this.tally.count(pillow.by, 'treffer');
      }
      events.push({ type: 'hit', pillow, who });
    }
  }

  private tumble(who: Sleeper, now: number, events: KissenEvent[]): void {
    const by = fallOut(who, now, Infinity, KISSEN_RULES.creditS);
    who.chargeAt = null;
    if (by !== null) {
      this.board.add(by, KISSEN_RULES.outPoints);
      this.tally.count(by, 'raus');
    }
    events.push({ type: 'fall', who });
  }
}
