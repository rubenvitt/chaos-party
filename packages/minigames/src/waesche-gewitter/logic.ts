/**
 * Logik von Wäsche vorm Gewitter (rein, MG-184): Seitenansicht, alle laufen auf einer Linie. A
 * pflückt das nächste Wäschestück von der Leine oder vom Boden, am Korb links wird der Stapel
 * abgelegt. Je größer der Stapel, desto langsamer. Die Regenwand rückt von rechts vor: Nasse Wäsche
 * bringt nur einem selbst noch einen Punkt. Eine Bö reißt allen, die laufen, die obere Hälfte weg und
 * weht neue Wäsche aus dem Nachbargarten herüber.
 */
import {
  CoopRules,
  isLaneMoving,
  setLaneStick,
  stepLane,
  type HighlightRule,
  type LaneWalker,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const LAUNDRY_RULES = {
  halfX: 8.6,
  basket: -7.6,
  basketR: 1,
  walk: 4.9,
  /** Langsamer je Stück auf dem Arm. */
  drag: 0.1,
  most: 4,
  reach: 0.85,
  pluckS: 0.42,
  /** Wer ins Leere greift, stolpert kurz. */
  missS: 0.55,
  /** Stücke auf der Leine und ihr Abstand zum Korb. */
  pieces: [14, 19, 24],
  /** So viele Teile weht jede Bö vom Nachbargarten herüber. */
  blownIn: [6, 9, 12],
  from: -4.6,
  to: 8.2,
  /** Wert trocken je Sorte (Socke, Hemd, Laken) und nass. */
  worth: [1, 2, 3],
  /** Nass zählt nur noch für einen selbst. */
  wet: 1,
  /** Regenwand: Start in Sekunden und wo sie am Ende steht. */
  rainFrom: 5,
  rainEnd: -6.4,
  gustEvery: [7, 5],
  warnS: 1.2,
  gustS: 0.7,
  /** Ab so vielen Stücken reißt die Bö etwas weg. */
  gustMin: 2,
} as const;

export interface Cloth {
  readonly id: number;
  /** 0 = Socke, 1 = Hemd, 2 = Laken. */
  readonly kind: 0 | 1 | 2;
  readonly tone: number;
  x: number;
  at: 'leine' | 'boden' | 'arm' | 'korb';
  wet: boolean;
}

export interface Helper extends LaneWalker {
  readonly slot: Slot;
  readonly pile: Cloth[];
  pluckAt: number;
  startledUntil: number;
}

export type LaundryEvent =
  | { readonly type: 'pluck' | 'blown'; readonly who: Helper }
  | { readonly type: 'basket'; readonly who: Helper; readonly points: number }
  | { readonly type: 'warn' | 'gust' | 'rain' };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'laken', min: 2, text: (name, n) => `${name} rettet ${n} trockene Laken.` },
  {
    kind: 'top',
    stat: 'stapel',
    min: 4,
    text: (name, n) => `${name} schleppt ${n} Teile auf einmal.`,
  },
  { kind: 'top', stat: 'weg', min: 2, text: (name, n) => `${name} verliert ${n} Teile im Wind.` },
];

export class LaundryLogic extends CoopRules<'laken' | 'stapel' | 'weg'> {
  protected readonly highlightRules = HIGHLIGHTS;
  protected override readonly sharedName = 'Im Korb';
  protected readonly goals = [
    [25, 45, 62],
    [40, 65, 92],
    [55, 90, 125],
  ] as const;
  readonly helpers: readonly Helper[];
  readonly cloths: readonly Cloth[];
  /** Hier beginnt der Regen, rechts davon ist alles nass. */
  rainX = 12;
  gustAt: number = LAUNDRY_RULES.gustEvery[0];
  private warned = false;
  private blowing = false;
  private saved = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    const R = LAUNDRY_RULES;
    this.helpers = slots.map((slot, n) => ({
      ...{ slot, x: -5 + n * 1.1, facing: 1, stickX: 0 },
      ...{ pile: [], pluckAt: -9, startledUntil: 0 },
    }));
    const count = this.perCrew(R.pieces);
    this.cloths = Array.from({ length: count }, (_, id): Cloth => {
      const spread = (R.to - R.from) / (count - 1);
      // Weiter weg vom Korb hängen die größeren Stücke.
      const roll = rng.next() * 0.55 + (0.45 * id) / count;
      const kind = roll < 0.42 ? 0 : roll < 0.68 ? 1 : 2;
      return { id, kind, tone: id % 4, x: R.from + id * spread, at: 'leine', wet: false };
    });
  }

  get shared(): number {
    return this.saved;
  }

  helper(slot: Slot): Helper | undefined {
    return this.helpers.find((who) => who.slot === slot);
  }

  /** Bö in Sicht (0–1 bis sie da ist), sonst `null`. */
  get warning(): number | null {
    const left = this.gustAt - this.clock.time;
    return left > LAUNDRY_RULES.warnS ? null : 1 - Math.max(0, left) / LAUNDRY_RULES.warnS;
  }

  get gusty(): boolean {
    return this.blowing;
  }

  setStick(slot: Slot, x: number): null {
    const who = this.helper(slot);
    if (who) setLaneStick(who, x);
    return null;
  }

  press(slot: Slot): LaundryEvent | null {
    const R = LAUNDRY_RULES;
    const who = this.helper(slot);
    const now = this.clock.time;
    if (!who || now < who.pluckAt + R.pluckS || now < who.startledUntil) return null;
    if (who.pile.length >= R.most) return null;
    let found: Cloth | null = null;
    for (const cloth of this.cloths) {
      if (cloth.at !== 'leine' && cloth.at !== 'boden') continue;
      const gap = Math.abs(cloth.x - who.x);
      if (gap <= R.reach && (!found || gap < Math.abs(found.x - who.x))) found = cloth;
    }
    who.pluckAt = now;
    if (!found) {
      who.startledUntil = now + R.missS;
      return null;
    }
    found.at = 'arm';
    who.pile.push(found);
    this.tally.peak(slot, 'stapel', who.pile.length);
    return { type: 'pluck', who };
  }

  speed(who: Helper): number {
    return LAUNDRY_RULES.walk * (1 - LAUNDRY_RULES.drag * who.pile.length);
  }

  step(dt: number): LaundryEvent[] {
    if (this.finished) return [];
    const R = LAUNDRY_RULES;
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: LaundryEvent[] = [];
    this.pour(now, events);
    this.blow(now, events);
    for (const who of this.helpers) {
      // Beim Pflücken bleibt man kurz stehen.
      if (now < who.startledUntil || now < who.pluckAt + R.pluckS * 0.8) continue;
      stepLane(who, dt, this.speed(who), R.halfX);
      if (who.pile.length === 0 || Math.abs(who.x - R.basket) > R.basketR) continue;
      const points = who.pile.reduce((sum, cloth) => {
        if (!cloth.wet) this.saved += R.worth[cloth.kind];
        cloth.at = 'korb';
        if (cloth.kind === 2 && !cloth.wet) this.tally.count(who.slot, 'laken');
        return sum + (cloth.wet ? R.wet : R.worth[cloth.kind]);
      }, 0);
      who.pile.length = 0;
      this.board.add(who.slot, points);
      events.push({ type: 'basket', who, points });
    }
    return events;
  }

  /** Trockene Wäsche von nebenan landet auf dem Rasen, möglichst noch vor dem Regen. */
  private blowIn(): void {
    const R = LAUNDRY_RULES;
    const to = Math.max(1, Math.min(R.to, this.rainX - 1));
    for (const cloth of this.cloths
      .filter(({ at }) => at === 'korb')
      .slice(0, this.perCrew(R.blownIn)))
      Object.assign(cloth, { at: 'boden', wet: false, x: -2 + this.rng.next() * (to + 2) });
  }

  private pour(now: number, events: LaundryEvent[]): void {
    const R = LAUNDRY_RULES;
    if (now < R.rainFrom) return;
    if (this.rainX > R.halfX + 1) events.push({ type: 'rain' });
    const share = (now - R.rainFrom) / (this.clock.limitS - R.rainFrom);
    this.rainX = R.halfX + 1 - share * (R.halfX + 1 - R.rainEnd);
    for (const cloth of this.cloths)
      if (cloth.x >= this.rainX && (cloth.at === 'leine' || cloth.at === 'boden')) cloth.wet = true;
  }

  private blow(now: number, events: LaundryEvent[]): void {
    const R = LAUNDRY_RULES;
    if (!this.warned && this.warning !== null) {
      this.warned = true;
      events.push({ type: 'warn' });
    }
    if (now < this.gustAt) return;
    if (!this.blowing) {
      this.blowing = true;
      this.blowIn();
      events.push({ type: 'gust' });
    }
    for (const who of this.helpers) {
      if (!isLaneMoving(who) || who.pile.length < R.gustMin || now < who.startledUntil) continue;
      const lost = who.pile.splice(Math.floor(who.pile.length / 2));
      for (const [n, cloth] of lost.entries()) {
        cloth.at = 'boden';
        cloth.x = Math.min(R.halfX, who.x + 1.6 + n * 0.7 + this.rng.next() * 1.2);
      }
      who.startledUntil = now + 0.7;
      this.tally.count(who.slot, 'weg', lost.length);
      events.push({ type: 'blown', who });
    }
    if (now < this.gustAt + R.gustS) return;
    const [slow, fast] = R.gustEvery;
    this.gustAt = now + slow + (fast - slow) * this.clock.progress;
    this.warned = false;
    this.blowing = false;
  }
}
