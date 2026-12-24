/**
 * Logik von Hüpfburg-Hoppla (rein, MG-024): Jede Figur ist immer in einem Sprungbogen oder kurz am
 * Boden. Ein Plumps (A) schießt nach unten; beim Aufschlag fliegt hoch und weg, wer nah genug und
 * nicht gerade selbst weit oben ist. Schlagen zwei gleichzeitig nebeneinander auf, fliegen beide
 * doppelt hoch. In der Luft kann man lenken – zum Stern oder zurück in die Burg.
 */
import {
  MatchRules,
  comeBack,
  createShover,
  fallOut,
  isOut,
  isSafe,
  nearestWithin,
  polar,
  returners,
  setWalkerStick,
  shove,
  stepShover,
  type HighlightRule,
  type Point,
  type Shover,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const BURG_RULES = {
  radius: 5,
  goal: 15,
  speed: 3.7,
  friction: 0.9,
  /** Sprungbögen: Scheitelhöhe und Dauer. */
  hop: { apex: 0.75, airS: 0.6 },
  launch: { apex: 3.3, airS: 1.3 },
  double: { apex: 4.6, airS: 1.6 },
  restS: 0.08,
  /** Plumps: frühester Zeitpunkt im Bogen, Fallzeit, Liegenbleiben, Pause. */
  plump: { fromS: 0.12, dropS: 0.2, flatS: 0.35, missS: 1.1, waitS: 1.1 },
  waveRadius: 1.9,
  /** Wer höher ist als das, spürt den Plumps nicht. */
  waveHeight: 0.6,
  push: 4.6,
  togetherS: 0.22,
  stars: 3,
  starY: 2.9,
  starReach: { side: 0.95, up: 1.2 },
  starEveryS: 1.7,
  starPoints: 2,
  /** Für den, der den Sternpflücker hochgeworfen hat. */
  assistPoints: 1,
  outPoints: 4,
  fallPoints: 2,
  creditS: 2.4,
  outS: 1.6,
  graceS: 1,
} as const;

export interface Hopper extends Shover {
  /** Laufender Bogen: Beginn, Dauer, Höhe; danach `restS` am Boden. */
  hopAt: number;
  airS: number;
  apex: number;
  /** Aufschlag des laufenden Plumps (`null` = keiner), aus welcher Höhe und wann wieder. */
  plumpAt: number | null;
  plumpFrom: number;
  plumpReadyAt: number;
  /** Letzter Aufschlag (für den Doppelwurf) und wie lange man danach platt liegt. */
  slamAt: number;
  flatUntil: number;
}

export interface Star extends Point {
  readonly id: number;
  readonly bornAt: number;
}

export type BurgEvent =
  | { readonly type: 'plump' }
  | { readonly type: 'slam'; readonly who: Hopper; readonly launched: readonly Hopper[] }
  | { readonly type: 'double'; readonly at: Point }
  | { readonly type: 'star'; readonly star: Star; readonly who: Hopper }
  | { readonly type: 'fall' | 'back'; readonly who: Hopper };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'raus', min: 2, text: (name, n) => `${name} wirft ${n}× jemanden raus.` },
  { kind: 'top', stat: 'stern', min: 3, text: (name, n) => `${name} pflückt ${n} Sterne.` },
  { kind: 'top', stat: 'doppel', text: (name) => `${name} fliegt beim Doppelwurf ganz hoch.` },
  { kind: 'top', stat: 'flug', min: 2, text: (name, n) => `${name} segelt ${n}× über den Rand.` },
];

export class BurgLogic extends MatchRules<'raus' | 'stern' | 'doppel' | 'flug'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly hoppers: Hopper[];
  readonly stars: Star[] = [];
  private starAt = 0;
  private nextId = 1;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.hoppers = slots.map((slot, index) => {
      const { x, z } = polar(((index + 0.5) / slots.length) * Math.PI * 2, 2.4);
      const { apex, airS } = BURG_RULES.hop;
      const jump = { hopAt: index * 0.13, airS, apex, plumpAt: null, plumpFrom: 0 };
      const plump = { plumpReadyAt: 0.6, slamAt: -9, flatUntil: 0 };
      return { ...createShover(slot, x, z, Math.atan2(-x, -z)), ...jump, ...plump };
    });
    for (let n = 0; n < BURG_RULES.stars; n++) this.hangStar(0);
  }

  /** Zuerst am Ziel beendet die Partie. */
  override get finished(): boolean {
    return super.finished || this.slots.some((slot) => this.board.get(slot) >= BURG_RULES.goal);
  }

  hopper(slot: Slot): Hopper | undefined {
    return this.hoppers.find((who) => who.slot === slot);
  }

  setStick(slot: Slot, x: number, y: number): void {
    const who = this.hopper(slot);
    if (who) setWalkerStick(who, x, y);
  }

  height(who: Hopper): number {
    const now = this.clock.time;
    if (who.plumpAt !== null) {
      return who.plumpFrom * Math.max(0, (who.plumpAt - now) / BURG_RULES.plump.dropS);
    }
    const p = (now - who.hopAt) / who.airS;
    return p <= 0 || p >= 1 ? 0 : 4 * who.apex * p * (1 - p);
  }

  plump(slot: Slot): BurgEvent | null {
    const who = this.hopper(slot);
    const now = this.clock.time;
    const { fromS, dropS, waitS } = BURG_RULES.plump;
    if (!who || isOut(who) || who.plumpAt !== null || now < who.plumpReadyAt) return null;
    if (now < who.hopAt + fromS || now > who.hopAt + who.airS - 0.05) return null;
    Object.assign(who, { plumpFrom: this.height(who), plumpAt: now + dropS });
    who.plumpReadyAt = now + dropS + waitS;
    return { type: 'plump' };
  }

  step(dt: number): BurgEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: BurgEvent[] = [];
    for (const who of this.hoppers) this.move(who, now, dt);
    for (const who of this.hoppers) {
      if (who.plumpAt !== null && now >= who.plumpAt) this.slam(who, now, events);
      else this.land(who, now, events);
    }
    this.pick(now, events);
    for (const who of returners(this.hoppers, now)) {
      comeBack(who, polar(this.rng.next() * Math.PI * 2, 1), now, BURG_RULES.graceS);
      this.leap(who, now, BURG_RULES.hop);
      events.push({ type: 'back', who });
    }
    return events;
  }

  private move(who: Hopper, now: number, dt: number): void {
    if (now < who.flatUntil || who.plumpAt !== null) return;
    stepShover(who, dt, now, BURG_RULES);
  }

  private leap(who: Hopper, now: number, arc: { apex: number; airS: number }): void {
    Object.assign(who, { hopAt: now, plumpAt: null, flatUntil: 0, ...arc });
  }

  /** Aufschlag: alle nah genug fliegen hoch und vom Plumps weg. */
  private slam(who: Hopper, now: number, events: BurgEvent[]): void {
    const { plump, waveRadius, waveHeight, push, togetherS, launch } = BURG_RULES;
    Object.assign(who, { plumpAt: null, slamAt: now, flatUntil: now + plump.flatS });
    who.hopAt = who.flatUntil;
    Object.assign(who, BURG_RULES.hop, { vx: 0, vz: 0 });
    const close = this.hoppers.filter((other) => {
      const near = Math.hypot(other.x - who.x, other.z - who.z) <= waveRadius;
      return other !== who && near && !isOut(other) && !isSafe(other, now);
    });
    const twin = close.find((other) => now - other.slamAt <= togetherS);
    if (twin) {
      for (const [one, other] of [[who, twin] as const, [twin, who] as const]) {
        this.leap(one, now, BURG_RULES.double);
        shove(one, one.x - other.x, one.z - other.z, push * 0.35, null, now);
        one.slamAt = -9;
        this.tally.count(one.slot, 'doppel');
      }
      events.push({ type: 'double', at: { x: (who.x + twin.x) / 2, z: (who.z + twin.z) / 2 } });
    }
    const low = (other: Hopper) => other.plumpAt === null && this.height(other) <= waveHeight;
    const launched = close.filter((other) => other !== twin && low(other));
    for (const other of launched) {
      this.leap(other, now, launch);
      Object.assign(other, { vx: 0, vz: 0 });
      shove(other, other.x - who.x, other.z - who.z, push, who.slot, now);
    }
    // Daneben geplumpst: Man liegt lange platt und fliegt beim nächsten Plumps selbst.
    if (!twin && launched.length === 0) who.flatUntil = who.hopAt = now + plump.missS;
    events.push({ type: 'slam', who, launched });
  }

  /** Bogen zu Ende: in der Burg weiterhüpfen, daneben fällt man hinaus. */
  private land(who: Hopper, now: number, events: BurgEvent[]): void {
    if (isOut(who) || now < who.hopAt + who.airS) return;
    const { radius, restS, hop, outS, creditS, fallPoints, outPoints } = BURG_RULES;
    if (Math.hypot(who.x, who.z) <= radius) {
      Object.assign(who, { vx: 0, vz: 0 });
      if (now >= who.hopAt + who.airS + restS) this.leap(who, now, hop);
      return;
    }
    const by = fallOut(who, now, outS, creditS);
    this.board.add(who.slot, -fallPoints);
    this.tally.count(who.slot, 'flug');
    if (by !== null) {
      this.board.add(by, outPoints);
      this.tally.count(by, 'raus');
    }
    events.push({ type: 'fall', who });
  }

  private pick(now: number, events: BurgEvent[]): void {
    const { starReach, starY, stars, starEveryS, starPoints, assistPoints, creditS } = BURG_RULES;
    for (const star of [...this.stars]) {
      const high = (who: Hopper) => !isOut(who) && this.height(who) + starReach.up >= starY;
      const who = nearestWithin(this.hoppers, star, starReach.side, high);
      if (!who) continue;
      this.stars.splice(this.stars.indexOf(star), 1);
      this.starAt = now + starEveryS;
      this.board.add(who.slot, starPoints);
      this.tally.count(who.slot, 'stern');
      if (who.pushedBy !== null && now - who.pushedAt <= creditS) {
        this.board.add(who.pushedBy, assistPoints);
      }
      events.push({ type: 'star', star, who });
    }
    if (this.stars.length < stars && now >= this.starAt) {
      this.hangStar(now);
      this.starAt = now + starEveryS;
    }
  }

  private hangStar(now: number): void {
    const at = polar(
      this.rng.next() * Math.PI * 2,
      1 + this.rng.next() * (BURG_RULES.radius - 1.4),
    );
    this.stars.push({ id: this.nextId++, bornAt: now, ...at });
  }
}
