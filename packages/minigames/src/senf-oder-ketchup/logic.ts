/**
 * Logik von Senf oder Ketchup (rein, MG-223): Alle bekommen dieselben Würstchen auf ihr Band. Ein
 * Druck schickt Soße los, sie tritt erst nach der Verzögerung der Tube aus. Gewertet wird, wie
 * mittig sie das Würstchen trifft; die Leitung jedes Platzes gleicht `LagTrim` aus.
 */
import {
  LagTrim,
  MatchRules,
  gradeOf,
  type Grade,
  type HighlightRule,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const SENF_RULES = {
  /** Verzögerung einer freien Tube, Zuwachs je Druck, ab dann rülpst sie sich frei (s). */
  delay: 0.25,
  clog: 0.13,
  most: 0.9,
  /** Abstand der Würstchen (s) am Anfang und am Ende. */
  every: [1.55, 0.85],
  firstAt: 2.4,
  /** So lange sieht man ein Würstchen heranrollen (s). */
  travelS: 2.6,
  /** Dieselbe Tube braucht einen Moment Pause (s). */
  pauseS: 0.25,
  windows: { perfect: 0.1, good: 0.24 },
  perfect: 3,
  good: 2,
  wrong: 1,
  /** So oft liegt ein Riesenwürstchen auf dem Band, es zählt so viel mal. */
  giant: 0.2,
  giantTimes: 5,
} as const;

const R = SENF_RULES;
export type Sauce = 0 | 1;

export interface Sausage {
  readonly index: number;
  readonly sauce: Sauce;
  readonly giant: boolean;
  /** Wann es genau unter den Tuben liegt. */
  readonly at: number;
}

export interface Squirt {
  readonly sauce: Sauce;
  readonly pressedAt: number;
  readonly outAt: number;
}

export interface Stand {
  readonly slot: Slot;
  /** Verzögerung je Tube (s). */
  readonly delay: [number, number];
  readonly squirts: Squirt[];
  readonly readyAt: [number, number];
  /** Soße auf welchem Würstchen: Nummer → Ergebnis. */
  readonly topped: Map<number, Grade | 'wrong'>;
}

export interface SenfEvent {
  readonly type: 'press' | 'burp' | 'perfect' | 'good' | 'wrong' | 'spill';
  readonly slot: Slot;
  readonly sauce: Sauce;
}

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'mittig', min: 5, text: (n, c) => `${n} trifft ${c}× genau die Mitte.` },
  { kind: 'top', stat: 'boden', min: 4, text: (n, c) => `${n} würzt ${c}× das Förderband.` },
];

export class SenfLogic extends MatchRules<'mittig' | 'boden'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly sausages: Sausage[] = [];
  readonly stands: Stand[];
  readonly trim = new LagTrim();

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.stands = slots.map((slot) => ({
      ...{ slot, delay: [R.delay, R.delay], squirts: [], readyAt: [0, 0], topped: new Map() },
    }));
    let at: number = R.firstAt;
    for (let index = 0; at < this.clock.limitS - 0.4; index++) {
      const giant = index > 1 && rng.next() < R.giant;
      this.sausages.push({ index, sauce: rng.next() < 0.5 ? 0 : 1, giant, at });
      const share = at / this.clock.limitS;
      const every = R.every[0] + (R.every[1] - R.every[0]) * share;
      at += every * (0.85 + rng.next() * 0.45);
    }
  }

  stand(slot: Slot): Stand | undefined {
    return this.stands.find((stand) => stand.slot === slot);
  }

  press(slot: Slot, sauce: Sauce): SenfEvent | null {
    const stand = this.stand(slot);
    const now = this.clock.time;
    if (!stand || this.finished || now < stand.readyAt[sauce]) return null;
    const { delay, readyAt, squirts } = stand;
    readyAt[sauce] = now + R.pauseS;
    squirts.push({ sauce, pressedAt: now, outAt: now + delay[sauce] });
    delay[sauce] += R.clog;
    if (delay[sauce] <= R.most) return { type: 'press', slot, sauce };
    delay[sauce] = R.delay;
    return { type: 'burp', slot, sauce };
  }

  step(dt: number): SenfEvent[] {
    if (this.finished) return [];
    const events: SenfEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    for (const stand of this.stands) {
      for (const squirt of [...stand.squirts]) {
        if (now < squirt.outAt) continue;
        stand.squirts.splice(stand.squirts.indexOf(squirt), 1);
        events.push(this.land(stand, squirt));
      }
    }
    return events;
  }

  private land(stand: Stand, { outAt, sauce }: Squirt): SenfEvent {
    const { slot, topped } = stand;
    const meant = this.trim.meant(slot, outAt);
    const next = this.sausages
      .filter(({ index }) => !topped.has(index))
      .sort((a, b) => Math.abs(a.at - meant) - Math.abs(b.at - meant))[0];
    const grade = next ? gradeOf(meant - next.at, R.windows) : null;
    if (next) this.trim.learn(slot, outAt, next.at);
    if (!next || !grade) {
      this.tally.count(slot, 'boden');
      return { type: 'spill', slot, sauce };
    }
    if (next.sauce !== sauce) {
      topped.set(next.index, 'wrong');
      this.board.add(slot, -R.wrong);
      return { type: 'wrong', slot, sauce };
    }
    topped.set(next.index, grade);
    if (grade === 'perfect') this.tally.count(slot, 'mittig');
    this.board.add(slot, R[grade] * (next.giant ? R.giantTimes : 1));
    return { type: grade, slot, sauce };
  }
}
