/**
 * Logik von Lichterkette (rein, MG-217): Jeder Lichtpunkt springt im festen Takt von Lampe zu Lampe.
 * A färbt die Lampe unter ihm, wenn sie dunkel ist oder flackert; Punkte = Länge der eigenen Reihe,
 * an die sie anschließt (gedeckelt). Auf einer brennenden gibt es einen Kurzschluss. Lampen
 * brennen aus und flackern vorher. Es gilt die Lampe, die beim Drücken gemeint war (`LagTrim`).
 */
import {
  LagTrim,
  MatchRules,
  Territory,
  arenaLayout,
  type HighlightRule,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const KETTE_RULES = {
  bulbs: 28,
  radius: 6,
  /** Zeit je Lampe, am Anfang und am Ende der Partie. */
  hopS: [0.3, 0.23],
  burnS: 9,
  flickerS: 2.2,
  maxPoints: 4,
  shortS: 1.1,
  /** Nachsicht: So knapp nach dem Weiterspringen gilt noch die vorige Lampe. */
  graceS: 0.05,
  turnS: 0.25,
} as const;

export const KETTE_ARENA = arenaLayout({ form: 'rund', radius: KETTE_RULES.radius + 0.8 });

export interface Runner {
  readonly slot: Slot;
  bulb: number;
  /** Lampe davor. */
  before: number;
  dir: 1 | -1;
  /** Wann der Punkt auf diese Lampe kam und wann er weiterspringt. */
  since: number;
  nextAt: number;
  shortUntil: number;
  /** Gerade angeknipst (doppeltes Tippen schadet nicht). */
  lastLit: number | null;
  turnReadyAt: number;
}

export type KetteEvent =
  | { type: 'lit'; slot: Slot; bulb: number; points: number; stolen: boolean }
  | { type: 'short'; slot: Slot; bulb: number }
  | { type: 'turn'; slot: Slot }
  | { type: 'out'; slot: Slot; bulb: number };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'reihe',
    min: 4,
    text: (name, n) => `${name} hat ${n} Lampen in einer Reihe.`,
  },
  { kind: 'top', stat: 'kurz', min: 3, text: (name, n) => `${name} baut ${n} Kurzschlüsse.` },
  {
    kind: 'top',
    stat: 'geklaut',
    min: 3,
    text: (name, n) => `${name} schnappt ${n} flackernde Lampen.`,
  },
];

/** Lampe im Ring, auch über den Anfang hinaus. */
export function ringBulb(index: number): number {
  return ((index % KETTE_RULES.bulbs) + KETTE_RULES.bulbs) % KETTE_RULES.bulbs;
}

export class KetteLogic extends MatchRules<'reihe' | 'kurz' | 'geklaut'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly runners: Runner[];
  readonly lag = new LagTrim();
  readonly bulbs = new Territory(KETTE_RULES.bulbs);
  /** Wann eine Lampe ausbrennt. */
  readonly outAt: number[] = new Array<number>(KETTE_RULES.bulbs).fill(0);

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    const start = rng.int(0, KETTE_RULES.bulbs - 1);
    this.runners = slots.map((slot, index) => {
      const bulb = ringBulb(start + Math.round((index * KETTE_RULES.bulbs) / slots.length));
      const dir = index % 2 === 0 ? 1 : -1;
      const nextAt = KETTE_RULES.hopS[0];
      return {
        slot,
        bulb,
        before: bulb,
        dir,
        since: 0,
        nextAt,
        shortUntil: 0,
        lastLit: null,
        turnReadyAt: 0,
      };
    });
  }

  runner(slot: Slot): Runner | undefined {
    return this.runners.find((runner) => runner.slot === slot);
  }

  /** Takt der Lichtpunkte, wird langsam schneller. */
  get hopS(): number {
    const [from, to] = KETTE_RULES.hopS;
    return from + (to - from) * this.clock.progress;
  }

  /** Dunkel oder kurz vor dem Ausbrennen: darf man anknipsen. */
  open(bulb: number): boolean {
    return this.bulbs.at(bulb) === 0 || this.flickers(bulb);
  }

  flickers(bulb: number): boolean {
    const left = (this.outAt[bulb] ?? 0) - this.clock.time;
    return this.bulbs.at(bulb) !== 0 && left < KETTE_RULES.flickerS;
  }

  /** Eigene Lampen am Stück, wenn `slot` auch `bulb` hätte. */
  run(slot: Slot, bulb: number): number {
    let length = 1;
    for (const dir of [1, -1]) {
      let next = ringBulb(bulb + dir);
      while (this.bulbs.at(next) === slot && length < KETTE_RULES.bulbs) {
        length++;
        next = ringBulb(next + dir);
      }
    }
    return length;
  }

  /** A: Lampe unter dem Lichtpunkt anknipsen. */
  light(slot: Slot): KetteEvent | null {
    const runner = this.runner(slot);
    const now = this.clock.time;
    if (!runner || this.finished || now < runner.shortUntil) return null;
    const meant = this.lag.meant(slot, now) - runner.since;
    let { bulb } = runner;
    let center = runner.since + this.hopS / 2;
    if (meant < 0 || (meant < KETTE_RULES.graceS && !this.open(bulb))) {
      bulb = runner.before;
      center -= this.hopS;
    }
    this.lag.learn(slot, now, center);
    // Die eben selbst angeknipste noch einmal erwischt: Schwamm drüber.
    if (bulb === runner.lastLit && !this.flickers(bulb)) return null;
    if (!this.open(bulb)) {
      runner.shortUntil = now + KETTE_RULES.shortS;
      this.tally.count(slot, 'kurz');
      return { type: 'short', slot, bulb };
    }
    runner.lastLit = bulb;
    const owner = this.bulbs.claim(bulb, slot);
    const stolen = owner !== 0 && owner !== slot;
    this.outAt[bulb] = now + KETTE_RULES.burnS;
    const run = this.run(slot, bulb);
    const points = Math.min(KETTE_RULES.maxPoints, run);
    this.board.add(slot, points);
    this.tally.peak(slot, 'reihe', run);
    if (stolen) this.tally.count(slot, 'geklaut');
    return { type: 'lit', slot, bulb, points, stolen };
  }

  /** B: umdrehen. */
  turn(slot: Slot): KetteEvent | null {
    const runner = this.runner(slot);
    const now = this.clock.time;
    if (!runner || this.finished || now < runner.shortUntil || now < runner.turnReadyAt)
      return null;
    runner.dir = runner.dir === 1 ? -1 : 1;
    runner.turnReadyAt = now + KETTE_RULES.turnS;
    return { type: 'turn', slot };
  }

  step(dt: number): KetteEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: KetteEvent[] = [];
    for (const [bulb, slot] of this.bulbs.owners.entries()) {
      if (slot === 0 || now < (this.outAt[bulb] ?? 0)) continue;
      this.bulbs.claim(bulb, 0);
      events.push({ type: 'out', slot, bulb });
    }
    for (const runner of this.runners) {
      if (now < runner.shortUntil) {
        runner.nextAt = now + this.hopS;
        continue;
      }
      if (now < runner.nextAt) continue;
      if (runner.lastLit === runner.before) runner.lastLit = null;
      runner.before = runner.bulb;
      runner.bulb = ringBulb(runner.bulb + runner.dir);
      runner.since = now;
      runner.nextAt += this.hopS;
    }
    return events;
  }
}
