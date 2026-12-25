/**
 * Logik des Raketenstarts (rein, MG-190): Der Countdown zählt drei Schläge, dann zündet die
 * Rakete. Jede Person drückt den Knopf, den ihre Lampe zeigt, einmal und möglichst knapp vor dem
 * Start. Jeder rechtzeitige Hebel gibt Schub für alle. Kommt jemand zu spät, verpufft alles.
 * Danach tauschen die Hebel die Plätze, und der nächste Countdown läuft schneller.
 */
import {
  CoopRules,
  LAG_RULES,
  LagTrim,
  shuffled,
  type HighlightRule,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const LAUNCH_RULES = {
  /** Sekunden je Schlag im ersten und im letzten Countdown. */
  beatS: [0.95, 0.6],
  beats: 3,
  firstS: 1.4,
  restS: 1.5,
  /** So früh vor dem Start (Schläge) geben die Hebel frei. */
  openBeats: 1.5,
  /** So viel darf man nach dem Start noch dran sein (s). */
  late: 0.05,
  /** Punkte: einer für jeden Hebel, bis zu so viele mehr, je knapper. */
  close: 6,
  /** Spätere Starts zählen mehr. */
  bonusFrom: [0.4, 0.7],
  /** Schub je Hebel. */
  thrust: 2,
} as const;

export type Lever = 'a' | 'b';

export interface Pilot {
  readonly slot: Slot;
  /** Platz am Pult, von links. */
  seat: number;
  lever: Lever;
  /** Was in diesem Start passiert ist. */
  state: 'wartet' | 'gezogen' | 'falsch' | 'spaet';
  points: number;
  at: number;
}

export type LaunchEvent =
  | { readonly type: 'pull' | 'wrong' | 'late'; readonly who: Pilot }
  | { readonly type: 'count'; readonly left: number }
  | { readonly type: 'ignite'; readonly thrust: number; readonly fizzled: boolean }
  | { readonly type: 'swap' };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'knapp',
    min: 2,
    text: (name, n) => `${name} zieht ${n}× im letzten Moment.`,
  },
  { kind: 'top', stat: 'spaet', min: 1, text: (name, n) => `${name} verschläft ${n}× den Start.` },
  {
    kind: 'top',
    stat: 'falsch',
    min: 2,
    text: (name, n) => `${name} verwechselt ${n}× den Hebel.`,
  },
];

export class LaunchLogic extends CoopRules<'knapp' | 'spaet' | 'falsch'> {
  protected readonly highlightRules = HIGHLIGHTS;
  protected override readonly sharedName = 'Schub';
  protected readonly goals = [
    [20, 29, 36],
    [30, 43, 54],
    [40, 58, 72],
  ] as const;
  readonly pilots: readonly Pilot[];
  readonly lag = new LagTrim(1);
  beatS: number = LAUNCH_RULES.beatS[0];
  /** Zündung dieses Starts. */
  zeroAt: number;
  launches = 0;
  /** Zuletzt gezündet und wie gut. */
  ignitedAt = -9;
  lastThrust = 0;
  private lit = false;
  private counted: number = LAUNCH_RULES.beats + 1;
  private height = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.zeroAt = LAUNCH_RULES.firstS + LAUNCH_RULES.beats * this.beatS;
    this.pilots = slots.map((slot, seat) => ({
      ...{ slot, seat, lever: rng.next() < 0.5 ? 'a' : 'b' },
      ...{ state: 'wartet', points: 0, at: -9 },
    }));
  }

  /** Schub aller Starts zusammen. */
  get shared(): number {
    return this.height;
  }

  pilot(slot: Slot): Pilot | undefined {
    return this.pilots.find((who) => who.slot === slot);
  }

  /** Verbleibende Schläge (3, 2, 1), 0 = Zündung, `null` = Pause. */
  get count(): number | null {
    const left = (this.zeroAt - this.clock.time) / this.beatS;
    if (left > LAUNCH_RULES.beats) return null;
    return Math.max(0, Math.ceil(left));
  }

  get open(): boolean {
    return this.clock.time >= this.zeroAt - LAUNCH_RULES.openBeats * this.beatS;
  }

  press(slot: Slot, lever: Lever): LaunchEvent | null {
    const R = LAUNCH_RULES;
    const who = this.pilot(slot);
    const now = this.clock.time;
    if (who?.state !== 'wartet' || !this.open || this.finished) return null;
    who.at = now;
    if (lever !== who.lever) {
      who.state = 'falsch';
      this.tally.count(slot, 'falsch');
      return { type: 'wrong', who };
    }
    const off = this.lag.offset(slot, now, this.zeroAt);
    this.lag.learn(slot, now, this.zeroAt - 0.08);
    if (off > R.late) {
      who.state = 'spaet';
      this.tally.count(slot, 'spaet');
      return { type: 'late', who };
    }
    const close = Math.max(0, 1 + Math.min(0, off) / (R.openBeats * this.beatS));
    who.state = 'gezogen';
    who.points = 1 + Math.round(R.close * close ** 2) + this.bonus;
    this.board.add(slot, who.points);
    if (close > 0.88) this.tally.count(slot, 'knapp');
    return { type: 'pull', who };
  }

  private get bonus(): number {
    const { progress } = this.clock;
    return LAUNCH_RULES.bonusFrom.filter((from) => progress >= from).length;
  }

  step(dt: number): LaunchEvent[] {
    if (this.finished) return [];
    const R = LAUNCH_RULES;
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: LaunchEvent[] = [];
    const { count } = this;
    if (!this.lit && count !== null && count > 0 && count < this.counted) {
      this.counted = count;
      events.push({ type: 'count', left: count });
    }
    // Erst zünden, wenn auch der letzte pünktliche Druck angekommen sein kann.
    if (!this.lit && now >= this.zeroAt + R.late + LAG_RULES.maxS) {
      this.lit = true;
      const pulled = this.pilots.filter(({ state }) => state === 'gezogen').length;
      const fizzled = this.pilots.some(({ state }) => state === 'spaet');
      this.lastThrust = fizzled ? 0 : pulled * R.thrust;
      this.height += this.lastThrust;
      this.ignitedAt = now;
      this.launches++;
      events.push({ type: 'ignite', thrust: this.lastThrust, fizzled });
    }
    if (this.lit && now >= this.zeroAt + R.restS) events.push(...this.reset(now));
    return events;
  }

  private reset(now: number): LaunchEvent[] {
    const R = LAUNCH_RULES;
    const [slow, fast] = R.beatS;
    this.beatS = slow + (fast - slow) * this.clock.progress;
    const zero = now + 0.35 + R.beats * this.beatS;
    if (!this.clock.fitsBeforeEnd(zero - now + 0.5)) return [];
    this.zeroAt = zero;
    this.lit = false;
    this.counted = R.beats + 1;
    const seats = shuffled(
      this.pilots.map(({ seat }) => seat),
      this.rng,
    );
    for (const [n, who] of this.pilots.entries()) {
      const lever = this.rng.next() < 0.5 ? 'a' : 'b';
      Object.assign(who, { seat: seats[n] ?? n, lever, state: 'wartet', points: 0 });
    }
    return [{ type: 'swap' }];
  }
}
