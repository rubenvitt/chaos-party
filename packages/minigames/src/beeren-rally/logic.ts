/**
 * Logik von Beeren-Rally (rein, MG-006): eine Strecke vom Beerenbusch (rechts) zu den Nestern
 * (links). Am Busch füllt sich der Korb von selbst, jede Beere bremst. B leert den Korb ins
 * eigene Nest. A wirft eine Beere voraus: Auf dem Matschfleck rutscht jeder aus, der drüberläuft,
 * und verliert eine Beere. Wer zuerst das Ziel im Nest hat, beendet das Rennen.
 */
import {
  HazardField,
  MatchRules,
  aheadOf,
  clampToRect,
  createWalker,
  distance,
  isStunned,
  resolveBumps,
  setWalkerStick,
  stepWalker,
  stunWalker,
  type Bounds,
  type Hazard,
  type HighlightRule,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const RALLY_RULES = {
  halfX: 8,
  halfZ: 3.4,
  /** Ab hier wird gepflückt; die Nester stehen bei `nestX`. */
  bushX: 6.4,
  nestX: -7,
  nestRadius: 1.2,
  goal: 24,
  capacity: 8,
  pickEveryS: 0.32,
  speed: 6.4,
  loadDrag: 0.45,
  minSpeed: 2.6,
  /** Wurf: Weite, Flugzeit, Fleckgröße und Dauer, Abklingzeit. */
  throwDistance: 3,
  throwS: 0.35,
  splatRadius: 0.85,
  splatS: 4,
  throwCooldownS: 1,
  slipS: 0.8,
  /** Nach einem Ausrutscher so lange trittsicher. */
  steadyS: 1.2,
  finaleS: 8,
} as const;

const TRACK: Bounds = { kind: 'rect', halfX: RALLY_RULES.halfX, halfZ: RALLY_RULES.halfZ };
const BUMP = { bodyRadius: 0.4, knockback: 0, stunS: 0 };

export interface Runner extends WalkerState {
  readonly slot: Slot;
  readonly nest: { readonly x: number; readonly z: number };
  basket: number;
  pickAt: number;
  throwReadyAt: number;
}

export type RallyEvent =
  | { readonly type: 'pick' | 'full' | 'slip'; readonly who: Runner }
  | { readonly type: 'empty'; readonly who: Runner; readonly berries: number }
  | { readonly type: 'throw'; readonly who: Runner; readonly splat: Hazard }
  | { readonly type: 'splat'; readonly splat: Hazard }
  | { readonly type: 'won'; readonly who: Runner }
  | { readonly type: 'finale' };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'falle',
    min: 2,
    text: (name, n) => `${name} lässt ${n}× jemanden ausrutschen.`,
  },
  { kind: 'top', stat: 'rutsch', min: 2, text: (name, n) => `${name} rutscht ${n}× aus.` },
  { kind: 'top', stat: 'voll', min: 2, text: (name, n) => `${name} schleppt ${n} volle Körbe.` },
];

/** Lauftempo mit so vielen Beeren im Korb. */
export function rallySpeed(basket: number): number {
  return Math.max(RALLY_RULES.minSpeed, RALLY_RULES.speed - basket * RALLY_RULES.loadDrag);
}

export class RallyLogic extends MatchRules<'falle' | 'rutsch' | 'voll'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly runners: Runner[];
  readonly splats = new HazardField();
  /** Wer den Fleck geworfen hat (für Höhepunkte und den Bot). */
  readonly throwers = new Map<number, Slot>();
  winner: Slot | null = null;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, RALLY_RULES.finaleS);
    this.runners = slots.map((slot, index) => {
      const z = ((index + 0.5) / slots.length - 0.5) * RALLY_RULES.halfZ * 1.9;
      const nest = { x: RALLY_RULES.nestX, z };
      const walker = createWalker(nest.x + 0.6, z, Math.PI / 2);
      return { slot, ...walker, nest, basket: 0, pickAt: 0, throwReadyAt: 0 };
    });
  }

  override get finished(): boolean {
    return this.winner !== null || this.clock.expired;
  }

  runner(slot: Slot): Runner | undefined {
    return this.runners.find((runner) => runner.slot === slot);
  }

  setStick(slot: Slot, x: number, y: number): void {
    const runner = this.runner(slot);
    if (runner) setWalkerStick(runner, x, y);
  }

  atNest(runner: Runner): boolean {
    return distance(runner, runner.nest) <= RALLY_RULES.nestRadius;
  }

  /** B: Korb ins eigene Nest leeren. */
  empty(slot: Slot): RallyEvent[] {
    const who = this.runner(slot);
    if (!who || this.finished || who.basket === 0 || !this.atNest(who)) return [];
    const berries = who.basket;
    who.basket = 0;
    if (this.board.add(slot, berries) < RALLY_RULES.goal) return [{ type: 'empty', who, berries }];
    this.winner = slot;
    return [
      { type: 'empty', who, berries },
      { type: 'won', who },
    ];
  }

  /** A: eine Beere voraus auf den Weg werfen. */
  throwBerry(slot: Slot): RallyEvent | null {
    const who = this.runner(slot);
    const now = this.clock.time;
    if (!who || this.finished || who.basket === 0 || now < who.throwReadyAt) return null;
    if (isStunned(who, now)) return null;
    who.basket--;
    who.throwReadyAt = now + RALLY_RULES.throwCooldownS;
    const { throwDistance, throwS, splatRadius: radius, splatS, halfX, halfZ } = RALLY_RULES;
    const ahead = aheadOf(who, throwDistance);
    const at = clampToRect(ahead.x, ahead.z, halfX, halfZ);
    const splat = this.splats.add('matsch', { kind: 'circle', ...at, radius }, now, throwS, splatS);
    this.throwers.set(splat.id, slot);
    return { type: 'throw', who, splat };
  }

  step(dt: number): RallyEvent[] {
    if (this.finished) return [];
    const events: RallyEvent[] = [];
    if (this.clock.tick(dt).finaleStarted) events.push({ type: 'finale' });
    const now = this.clock.time;
    for (const change of this.splats.update(now)) {
      if (change.type === 'active') events.push({ type: 'splat', splat: change.hazard });
      if (change.type === 'over') this.throwers.delete(change.hazard.id);
    }
    for (const who of this.runners) {
      const walk = { speed: rallySpeed(who.basket), dashFactor: 1, dashS: 0, dashCooldownS: 0 };
      stepWalker(who, dt, now, walk, TRACK);
      this.fill(who, now, events);
    }
    resolveBumps(this.runners, now, BUMP, TRACK);
    for (const who of this.runners) this.slip(who, now, events);
    return events;
  }

  private fill(who: Runner, now: number, events: RallyEvent[]): void {
    const { bushX, capacity, pickEveryS } = RALLY_RULES;
    if (who.x < bushX || isStunned(who, now)) {
      who.pickAt = now + pickEveryS;
    } else if (now >= who.pickAt && who.basket < capacity) {
      who.pickAt = now + pickEveryS;
      who.basket++;
      if (who.basket === capacity) this.tally.count(who.slot, 'voll');
      events.push({ type: who.basket === capacity ? 'full' : 'pick', who });
    }
  }

  private slip(who: Runner, now: number, events: RallyEvent[]): void {
    if (now < who.stunUntil + RALLY_RULES.steadyS) return;
    const splat = this.splats.activeAt(who)[0];
    if (!splat) return;
    stunWalker(who, now, RALLY_RULES.slipS);
    who.basket = Math.max(0, who.basket - 1);
    this.tally.count(who.slot, 'rutsch');
    const thrower = this.throwers.get(splat.id);
    if (thrower && thrower !== who.slot) this.tally.count(thrower, 'falle');
    events.push({ type: 'slip', who });
  }
}
