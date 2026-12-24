/**
 * Logik von Schatzgrube (rein, MG-102): Vier Flutwellen nacheinander. Das Wasser steigt für alle
 * gleich, mal langsam, mal in angekündigten Schwällen. Wer gräbt, sammelt im Rucksack; gezählt wird
 * nur, was oben ankommt. Wer oben ist, fängt sofort eine neue Grube an.
 */
import { MatchRules, RiskBank, uniqueMax, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const GRUBEN_RULES = {
  /** So tief liegt der Fels, weiter kommt niemand. */
  rock: 12,
  digS: 0.36,
  eagerS: 0.2,
  /** Tempo beim Klettern (Schichten/s). */
  climb: 6.5,
  restS: 0.5,
  washedS: 1.3,
  /** Eine Flutwelle: so lange dauert sie, davon läuft das Wasser am Ende ab. */
  floodS: 12.5,
  drainS: 1.5,
  waterFrom: 14.5,
  waterTo: 0.6,
  /** Schwall: so weit springt das Wasser, so lange blubbert es vorher, so oft kommt einer. */
  gush: [1.4, 2.8],
  bubbleS: 0.7,
  gushS: 0.35,
  gushGapS: [1.9, 3.6],
  /** Maulwurf: Mindesttiefe, Vorwarnung, Pause, Anteil der Beute. */
  moleDepth: 4,
  moleWarnS: 1.4,
  moleGapS: [3.5, 6],
  moleShare: 0.5,
} as const;
const R = GRUBEN_RULES;

export interface Digger {
  readonly slot: Slot;
  state: 'graben' | 'klettern' | 'pause' | 'nass';
  /** Boden der Grube in Schichten. */
  floor: number;
  /** Wo die Figur gerade steht (beim Klettern über dem Boden). */
  depth: number;
  busyUntil: number;
  /** Ein Druck kurz vor dem nächsten Spatenstich gilt gleich danach (langsame Leitung). */
  eager: boolean;
}

export type GrubenEvent =
  | { readonly type: 'dig'; readonly digger: Digger }
  | { readonly type: 'rock'; readonly digger: Digger }
  | { readonly type: 'climb'; readonly digger: Digger }
  | { readonly type: 'safe'; readonly digger: Digger; readonly amount: number }
  | { readonly type: 'washed'; readonly digger: Digger; readonly lost: number }
  | { readonly type: 'bubble' }
  | { readonly type: 'mole'; readonly digger: Digger }
  | { readonly type: 'stolen'; readonly digger: Digger; readonly lost: number };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'tief',
    min: 8,
    text: (name, n) => `${name} gräbt sich ${n} Schichten tief.`,
  },
  { kind: 'top', stat: 'nass', min: 2, text: (name, n) => `${name} geht ${n}× baden.` },
  { kind: 'top', stat: 'beklaut', min: 1, text: (name) => `${name} füttert den Maulwurf durch.` },
];

export class GrubenLogic extends MatchRules<'tief' | 'nass' | 'beklaut'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly bank: RiskBank;
  readonly diggers: Digger[];
  /** Tiefe, in der gerade das Wasser steht. */
  water: number = R.waterFrom;
  /** Angekündigter Schwall: wann er kommt und wie weit. */
  gush: { at: number; until: number; by: number } | null = null;
  mole: { target: Digger; at: number } | null = null;
  private calm: number;
  private nextGush: number;
  private nextMole: number;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, R.floodS);
    this.bank = new RiskBank(slots, this.board);
    this.diggers = slots.map((slot) => {
      return { slot, state: 'graben', floor: 0, depth: 0, busyUntil: 0, eager: false };
    });
    this.calm = R.waterFrom;
    this.nextGush = this.between(R.gushGapS);
    this.nextMole = 4 + this.between([0, 2]);
  }

  /** Zeit seit Beginn dieser Flutwelle. */
  get tide(): number {
    return this.clock.time % R.floodS;
  }

  get draining(): boolean {
    return this.tide > R.floodS - R.drainS;
  }

  /** Wert der Schicht in dieser Tiefe. */
  worth(depth: number): number {
    return depth * (this.clock.finale ? 2 : 1);
  }

  digger(slot: Slot): Digger | undefined {
    return this.diggers.find((digger) => digger.slot === slot);
  }

  dig(slot: Slot): GrubenEvent | null {
    const digger = this.digger(slot);
    const now = this.clock.time;
    if (digger?.state !== 'graben' || this.finished) return null;
    if (now < digger.busyUntil) {
      digger.eager ||= digger.busyUntil - now <= R.eagerS;
      return null;
    }
    digger.eager = false;
    digger.busyUntil = now + R.digS;
    if (digger.floor >= R.rock) return { type: 'rock', digger };
    digger.floor++;
    digger.depth = digger.floor;
    this.bank.add(slot, this.worth(digger.floor));
    this.tally.peak(slot, 'tief', digger.floor);
    return { type: 'dig', digger };
  }

  climb(slot: Slot): GrubenEvent | null {
    const digger = this.digger(slot);
    if (digger?.state !== 'graben' || this.finished || digger.floor === 0) return null;
    digger.state = 'klettern';
    digger.eager = false;
    return { type: 'climb', digger };
  }

  step(dt: number): GrubenEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: GrubenEvent[] = [];
    this.flood(dt, now, events);
    for (const digger of this.diggers) {
      const { slot } = digger;
      if ((digger.state === 'pause' || digger.state === 'nass') && now >= digger.busyUntil) {
        Object.assign(digger, { state: 'graben', floor: 0, depth: 0 });
      }
      if (digger.state === 'klettern') {
        digger.depth = Math.max(0, digger.depth - R.climb * dt);
        if (digger.depth === 0) {
          Object.assign(digger, { state: 'pause', busyUntil: now + R.restS });
          events.push({ type: 'safe', digger, amount: this.bank.bank(slot) });
        }
      }
      if (digger.eager && now >= digger.busyUntil) {
        const event = this.dig(slot);
        if (event) events.push(event);
      }
      const inside = digger.state === 'graben' || digger.state === 'klettern';
      if (inside && digger.depth > 0 && digger.depth >= this.water) {
        const lost = this.bank.bust(slot);
        this.tally.count(slot, 'nass');
        Object.assign(digger, {
          state: 'nass',
          eager: false,
          depth: 0,
          busyUntil: now + R.washedS,
        });
        events.push({ type: 'washed', digger, lost });
      }
    }
    this.moleStep(now, events);
    return events;
  }

  private flood(dt: number, now: number, events: GrubenEvent[]): void {
    if (this.draining) {
      // Das Wasser läuft ab, die nächste Welle fängt wieder ganz unten an.
      this.gush = null;
      this.water = Math.min(R.waterFrom, this.water + ((R.waterFrom + 2) / R.drainS) * dt);
      this.calm = this.water;
      this.nextGush = now + R.drainS + this.between(R.gushGapS) * 0.7;
      return;
    }
    const pace = (R.waterFrom - R.waterTo) / (R.floodS - R.drainS);
    // Die Schwälle nehmen etwa die Hälfte des Wegs, den Rest steigt es gleichmäßig.
    this.calm -= pace * 0.5 * dt;
    const { gush } = this;
    if (gush && now >= gush.at) this.calm -= (gush.by / R.gushS) * dt;
    if (gush && now >= gush.until) this.gush = null;
    if (!gush && now >= this.nextGush) {
      const at = now + R.bubbleS;
      this.gush = { at, until: at + R.gushS, by: this.between(R.gush) };
      this.nextGush = at + this.between(R.gushGapS);
      events.push({ type: 'bubble' });
    }
    this.water = Math.max(R.waterTo, this.calm);
  }

  /** Der Maulwurf sucht sich die tiefste Grube aus und stiehlt, wenn dort noch jemand gräbt. */
  private moleStep(now: number, events: GrubenEvent[]): void {
    const { mole } = this;
    if (mole) {
      const { target } = mole;
      if (target.state !== 'graben' || this.deepest() !== target) {
        this.mole = null;
        this.nextMole = now + this.between(R.moleGapS);
      } else if (now >= mole.at) {
        const lost = this.bank.bust(target.slot, R.moleShare);
        this.tally.count(target.slot, 'beklaut');
        events.push({ type: 'stolen', digger: target, lost });
        this.mole = null;
        this.nextMole = now + this.between(R.moleGapS);
      }
      return;
    }
    const target = now >= this.nextMole ? this.deepest() : null;
    if (!target) return;
    this.mole = { target, at: now + R.moleWarnS };
    events.push({ type: 'mole', digger: target });
  }

  private deepest(): Digger | null {
    const inside = this.diggers.filter(({ state }) => state === 'graben');
    const best = uniqueMax(inside, ({ floor }) => floor);
    return best && best.floor >= R.moleDepth ? best : null;
  }

  private between([min, max]: readonly [number, number]): number {
    return min + this.rng.next() * (max - min);
  }
}
