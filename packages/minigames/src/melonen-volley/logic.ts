/**
 * Logik vom Melonen-Volley (rein, MG-173): Die Melone fliegt über die Hecke, ihr Schatten zeigt, wo
 * sie landet. Wer darunter steht, schlägt sie mit A zurück. Jeder Schlag macht sie weicher; ist sie
 * matschig, platzt sie beim nächsten Schlag. Landen oder Platzen kostet den Ballwechsel.
 */
import {
  createWalker,
  distance,
  isMoving,
  keepApart,
  otherSide,
  PairRules,
  setWalkerStick,
  stepWalker,
  strollRules,
  type Crews,
  type HighlightRule,
  type Point,
  type Side,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const VOLLEY_RULES = {
  halfX: 6.6,
  halfZ: 3.5,
  /** Abstand der Laufenden zur Hecke. */
  hedge: 0.75,
  speed: [5, 5.2, 4.4],
  /** So nah muss man am Schatten stehen. */
  reach: [1.25, 1.3, 1.25],
  /** Schlagen geht ab so kurz vor der Landung, vor `smashS` ist es ein harter Schlag. */
  hitS: 0.62,
  smashS: 0.34,
  lobS: 1.75,
  smashFlyS: 1.15,
  passS: 1.2,
  serveS: 2,
  restS: 1.3,
  /** So viele Schläge hält sie aus (harte zählen doppelt). */
  firm: [6, 9],
  hit: [1, 1, 1],
  rally: 5,
} as const;

export interface Hitter extends WalkerState {
  readonly slot: Slot;
  readonly side: Side;
  swingAt: number;
}

export interface Melon {
  from: Point;
  to: Point;
  at: number;
  flyS: number;
  /** Seite, auf der sie landet. */
  side: Side;
  hits: number;
  firm: number;
}

export type VolleyEvent =
  | { readonly type: 'swing'; readonly who: Hitter }
  | { readonly type: 'hit' | 'smash' | 'pass'; readonly who: Hitter }
  | { readonly type: 'burst' | 'land'; readonly at: Point; readonly side: Side };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'hart', min: 3, text: (name, n) => `${name} schlägt ${n}× knallhart.` },
  { kind: 'top', stat: 'matsch', text: (name, n) => `${name} trägt jetzt Melone, ${n}× sogar.` },
  { kind: 'top', stat: 'schlag', min: 5, text: (name, n) => `${name} rettet ${n} Melonen.` },
];

export class VolleyLogic extends PairRules<'schlag' | 'hart' | 'matsch'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly hitters: readonly Hitter[];
  melon: Melon;
  /** Ballwechsel vorbei bis … (dann neuer Aufschlag). */
  restUntil = 0;
  private lastHitter: [Slot | null, Slot | null] = [null, null];
  private serveTo: Side;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number, crews?: Crews) {
    super(slots, rng, timeLimitMs, crews);
    this.hitters = slots.map((slot) => {
      const side = this.sideOf(slot);
      const crew = this.crews[side];
      const z = crew.length > 1 ? (crew.indexOf(slot) === 0 ? 1.5 : -1.5) : 0;
      const x = side === 0 ? -3.4 : 3.4;
      return { slot, side, swingAt: -9, ...createWalker(x, z, side === 0 ? 1.57 : -1.57) };
    });
    this.serveTo = rng.next() < 0.5 ? 0 : 1;
    this.melon = this.serve();
  }

  private serve(): Melon {
    const R = VOLLEY_RULES;
    const [low, high] = R.firm;
    this.lastHitter = [null, null];
    const sign = this.serveTo === 0 ? -1 : 1;
    const to = { x: sign * (2.2 + this.rng.next() * 2.4), z: (this.rng.next() * 2 - 1) * 1.8 };
    return {
      ...{ from: { x: 0, z: 0 }, to, at: this.clock.time, flyS: R.serveS, side: this.serveTo },
      ...{ hits: 0, firm: low + Math.floor(this.rng.next() * (high - low + 1)) },
    };
  }

  hitter(slot: Slot): Hitter | undefined {
    return this.hitters.find((who) => who.slot === slot);
  }

  get resting(): boolean {
    return this.clock.time < this.restUntil;
  }

  /** Sekunden bis zur Landung. */
  get landsIn(): number {
    return this.melon.at + this.melon.flyS - this.clock.time;
  }

  /** Beim nächsten Schlag platzt sie. */
  get mushy(): boolean {
    return this.melon.hits >= this.melon.firm;
  }

  setStick(slot: Slot, x: number, y: number): null {
    this.stir(slot, Math.hypot(x, y) > 0.1);
    const who = this.hitter(slot);
    if (who) setWalkerStick(who, x, y);
    return null;
  }

  press(slot: Slot): VolleyEvent | null {
    const R = VOLLEY_RULES;
    const who = this.hitter(slot);
    const now = this.clock.time;
    if (!who || now < who.swingAt + 0.4) return null;
    this.stir(slot, isMoving(who));
    who.swingAt = now;
    const { melon } = this;
    const close = distance(who, melon.to) <= this.bySize(who.side, R.reach);
    if (this.resting || melon.side !== who.side || !close || this.landsIn > R.hitS)
      return { type: 'swing', who };
    if (this.mushy) {
      this.tally.count(slot, 'matsch');
      return this.lose(who.side, 'burst');
    }
    const forward = who.side === 0 ? 1 : -1;
    const deep = who.stickX * forward;
    const back = deep < -0.45 && this.crews[who.side].length > 1;
    const hard = !back && this.landsIn > R.smashS;
    melon.hits += hard ? 2 : 1;
    this.lastHitter[who.side] = slot;
    this.board.add(slot, this.bySize(who.side, R.hit));
    this.tally.count(slot, hard ? 'hart' : 'schlag');
    const mate = this.hitters.find((other) => other.side === who.side && other !== who);
    const to = back && mate ? { x: mate.x, z: mate.z } : this.target(who, forward, deep);
    melon.from = { ...melon.to };
    melon.to = to;
    melon.at = now;
    melon.flyS = back ? R.passS : hard ? R.smashFlyS : R.lobS;
    if (!back) melon.side = otherSide(who.side);
    return { type: back ? 'pass' : hard ? 'smash' : 'hit', who };
  }

  private target(who: Hitter, forward: number, deep: number): Point {
    const R = VOLLEY_RULES;
    const x = forward * (3.6 + deep * 2.1 + (this.rng.next() - 0.5) * 0.5);
    const z = who.stickY * 2.7 + (this.rng.next() - 0.5) * 0.7;
    return { x, z: Math.max(-R.halfZ + 0.6, Math.min(R.halfZ - 0.6, z)) };
  }

  /** Seite `side` verliert den Ballwechsel. */
  private lose(side: Side, type: 'burst' | 'land'): VolleyEvent {
    const won = otherSide(side);
    this.credit(won, VOLLEY_RULES.rally, this.lastHitter[won] ?? undefined);
    this.restUntil = this.clock.time + VOLLEY_RULES.restS;
    this.serveTo = side;
    return { type, at: { ...this.melon.to }, side };
  }

  step(dt: number): VolleyEvent[] {
    if (this.finished) return [];
    const R = VOLLEY_RULES;
    this.clock.tick(dt);
    const now = this.clock.time;
    const half = { kind: 'rect', halfX: (R.halfX - R.hedge) / 2, halfZ: R.halfZ - 0.4 } as const;
    for (const side of [0, 1] as const) {
      const middle = ((side === 0 ? -1 : 1) * (R.halfX + R.hedge)) / 2;
      const team = this.hitters.filter((who) => who.side === side);
      for (const who of team) {
        who.x -= middle;
        stepWalker(who, dt, now, strollRules(this.bySize(side, R.speed)), half);
      }
      keepApart(team, 0.45, half);
      for (const who of team) who.x += middle;
    }
    if (this.restUntil > 0) {
      if (this.resting) return [];
      this.restUntil = 0;
      this.melon = this.serve();
      return [];
    }
    return this.landsIn > 0 ? [] : [this.lose(this.melon.side, 'land')];
  }
}
