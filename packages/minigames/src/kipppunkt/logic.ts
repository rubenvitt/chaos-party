/**
 * Logik von Kipppunkt (rein, MG-220): Ein krummes Ding liegt auf einem Brett, ein Keil wandert
 * darunter hin und her. A stoppt ihn; je näher am Schwerpunkt, desto mehr Punkte. Der Schwerpunkt
 * kommt aus den sichtbaren Teilen des Dings, Eisen wiegt dabei ein Vielfaches.
 */
import {
  drawSome,
  LagTrim,
  MatchRules,
  RecallRounds,
  type HighlightRule,
  type RecallPhase,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

/** Teil eines Dings: Mitte (m, 0 = Mitte des Bretts), Durchmesser in x/y und ob es Eisen ist. */
export interface Lump {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly iron?: true;
}
export interface Oddity {
  readonly name: string;
  readonly color: string;
  readonly lumps: readonly Lump[];
}

const lump = (x: number, y: number, w: number, h = w): Lump => ({ x, y, w, h });
const iron = (x: number, y: number, w: number, h = w): Lump => ({ x, y, w, h, iron: true });

/** Krumme Dinge als Daten: Aus denselben Teilen werden Schwerpunkt und Bild. */
export const ODDITIES: readonly Oddity[] = [
  {
    name: 'Kartoffel',
    color: '#c79a5b',
    lumps: [lump(-0.55, 0.42, 1.05, 0.84), lump(0.45, 0.3, 0.8, 0.6), lump(1, 0.24, 0.46)],
  },
  {
    name: 'Keule',
    color: '#d9822b',
    lumps: [
      lump(-1.1, 0.12, 0.24),
      lump(-0.7, 0.14, 0.7, 0.24),
      lump(0, 0.2, 0.9, 0.36),
      lump(0.85, 0.46, 1, 0.92),
    ],
  },
  {
    name: 'Banane',
    color: '#ffd43b',
    lumps: [
      lump(-1.05, 0.5, 0.4, 0.3),
      lump(-0.6, 0.24, 0.62, 0.42),
      lump(0.05, 0.2, 0.8, 0.4),
      lump(0.68, 0.3, 0.56, 0.38),
      lump(1.08, 0.62, 0.26),
    ],
  },
  {
    name: 'Ente',
    color: '#ffe066',
    lumps: [
      lump(0.2, 0.42, 1.3, 0.84),
      lump(-0.65, 0.98, 0.62),
      lump(-1.05, 0.92, 0.3, 0.16),
      lump(1, 0.56, 0.34),
    ],
  },
  {
    name: 'Hammer',
    color: '#a8703c',
    lumps: [
      lump(0.55, 0.16, 1.3, 0.24),
      lump(-0.25, 0.16, 0.8, 0.24),
      iron(-0.85, 0.36, 0.56, 0.72),
    ],
  },
  {
    name: 'Raupe',
    color: '#74b816',
    lumps: [
      lump(-1, 0.2, 0.4),
      lump(-0.6, 0.24, 0.48),
      lump(-0.12, 0.28, 0.56),
      lump(0.42, 0.32, 0.64),
      iron(0.98, 0.26, 0.5),
    ],
  },
  {
    name: 'Hantel',
    color: '#ff922b',
    lumps: [iron(-0.95, 0.42, 0.62, 0.84), lump(0, 0.42, 1.4, 0.16), lump(1, 0.28, 0.42, 0.56)],
  },
  {
    name: 'Knochen',
    color: '#fff3d6',
    lumps: [
      lump(-1, 0.34, 0.52),
      lump(-0.9, 0.12, 0.36, 0.24),
      lump(0, 0.2, 1.7, 0.28),
      lump(1.02, 0.2, 0.36),
      iron(0.45, 0.42, 0.3),
    ],
  },
];

export const KIPP_RULES = {
  rounds: 7,
  showS: 0.8,
  askS: 4.8,
  /** Haben alle gestoppt, wird nach dieser Zeit gekippt. */
  hurryS: 0.4,
  solveS: 2.4,
  /** Der Keil wandert zwischen ±reach (m), je Runde schneller (m/s). */
  reach: 1.3,
  speed: [1.1, 1.8],
  ironWeight: 6,
  points: 10,
  /** Abzug je Meter neben dem Schwerpunkt. */
  perMeter: 17,
  closest: 2,
  /** So nah liegt es ganz still, bis dahin wackelt es nur (m). */
  steady: 0.09,
  wobble: 0.26,
  doubleFrom: 5,
} as const;
const R = KIPP_RULES;

/** Schwerpunkt in x: Gewicht wie der Rauminhalt der Teile, Eisen zählt mehrfach. */
export function balanceOf({ lumps }: Oddity): number {
  let mass = 0;
  let moment = 0;
  for (const { h, iron: heavy, w, x } of lumps) {
    const weight = w * h * Math.min(w, h) * (heavy ? R.ironWeight : 1);
    mass += weight;
    moment += weight * x;
  }
  return moment / mass;
}

export interface Tester {
  readonly slot: Slot;
  /** Wo der Keil steht, `null` = wandert noch. */
  stop: number | null;
  /** Abstand zum Schwerpunkt, mit Vorzeichen (+ = Keil zu weit rechts). */
  off: number;
  gain: number;
}

export type KippEvent =
  | { readonly type: 'phase'; readonly phase: RecallPhase }
  | { readonly type: 'stop'; readonly slot: Slot }
  | { readonly type: 'result'; readonly tester: Tester };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'still',
    min: 2,
    text: (name, n) => `${name} trifft ${n}× den Schwerpunkt.`,
  },
  {
    kind: 'top',
    stat: 'kippt',
    min: 3,
    text: (name, n) => `Bei ${name} fällt ${n}× alles herunter.`,
  },
  { kind: 'top', stat: 'wackelt', min: 2, text: (name) => `Bei ${name} wackelt es ganz gewaltig.` },
];

export class KippLogic extends MatchRules<'still' | 'kippt' | 'wackelt'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly testers: Tester[];
  readonly rounds = new RecallRounds({
    rounds: R.rounds,
    leadS: 0.3,
    showS: (round) => this.setUp(round),
    askS: () => R.askS,
    solveS: R.solveS,
  });
  thing = 0;
  /** Seitenverkehrt gelegt? */
  flip = 1;
  private start = 0;
  private readonly trim = new LagTrim(1);
  private readonly order: readonly number[];

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.testers = slots.map((slot) => ({ slot, stop: null, off: 0, gain: 0 }));
    // Erst drei Dinge ohne Eisen, danach kommt es dazu.
    const all = ODDITIES.map((_, n) => n);
    const heavy = all.filter((n) => ODDITIES[n]?.lumps.some((part) => part.iron));
    const light = all.filter((n) => !heavy.includes(n));
    const plain = drawSome(light, 3, rng);
    const rest = [...light.filter((n) => !plain.includes(n)), ...drawSome(heavy, 3, rng)];
    this.order = [...plain, ...drawSome(rest, rest.length, rng)];
  }

  override get finished(): boolean {
    return this.rounds.phase === 'ende' || super.finished;
  }

  get factor(): number {
    return this.rounds.round >= R.doubleFrom ? 2 : 1;
  }

  get oddity(): Oddity | undefined {
    return ODDITIES[this.thing];
  }

  get balance(): number {
    return this.oddity ? balanceOf(this.oddity) * this.flip : 0;
  }

  get speed(): number {
    const [slow, fast] = R.speed;
    return slow + (fast - slow) * (Math.max(0, this.rounds.round) / (R.rounds - 1));
  }

  tester(slot: Slot): Tester | undefined {
    return this.testers.find((tester) => tester.slot === slot);
  }

  /** Wo der Keil zur Zeit `at` ist: läuft gleichmäßig hin und her. */
  wedgeAt(at: number): number {
    const span = R.reach * 2;
    const way = (((this.start + at * this.speed) % (span * 2)) + span * 2) % (span * 2);
    return (way < span ? way : span * 2 - way) - R.reach;
  }

  stop(slot: Slot): KippEvent | null {
    const tester = this.tester(slot);
    if (tester?.stop !== null || this.rounds.phase !== 'fragen') return null;
    const now = this.clock.time;
    tester.stop = this.wedgeAt(this.trim.meant(slot, now));
    const crossing = this.crossing(now);
    if (crossing !== null) this.trim.learn(slot, now, crossing);
    if (this.testers.every((other) => other.stop !== null)) this.rounds.hurry(now, R.hurryS);
    return { type: 'stop', slot };
  }

  step(dt: number): KippEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const phase = this.rounds.poll(this.clock.time);
    if (!phase) return [];
    return [{ type: 'phase', phase }, ...(phase === 'loesen' ? this.solve() : [])];
  }

  /** Wann der Keil zuletzt unter dem Schwerpunkt war oder gleich sein wird (s), nahe `now`. */
  private crossing(now: number): number | null {
    let best: number | null = null;
    let nearest = 0.05;
    for (let at = now - 0.3; at <= now + 0.3; at += 0.01) {
      const gap = Math.abs(this.wedgeAt(at) - this.balance);
      if (gap >= nearest) continue;
      nearest = gap;
      best = at;
    }
    return best;
  }

  private setUp(round: number): number {
    this.thing = this.order[round % this.order.length] ?? 0;
    this.flip = this.rng.next() < 0.5 ? -1 : 1;
    this.start = this.rng.next() * R.reach * 4;
    for (const tester of this.testers) Object.assign(tester, { stop: null, off: 0, gain: 0 });
    return R.showS;
  }

  private solve(): KippEvent[] {
    for (const tester of this.testers) {
      // Wer nie drückt, dessen Keil bleibt am Rand liegen.
      const at = tester.stop ?? (this.balance > 0 ? -R.reach : R.reach);
      tester.stop = at;
      tester.off = at - this.balance;
    }
    const best = Math.min(...this.testers.map(({ off }) => Math.abs(off)));
    return this.testers.map((tester) => {
      const gap = Math.abs(tester.off);
      const near = Math.max(0, Math.round(R.points - gap * R.perMeter));
      tester.gain = (near + (near > 0 && gap === best ? R.closest : 0)) * this.factor;
      this.board.add(tester.slot, tester.gain);
      const kind = gap <= R.steady ? 'still' : gap <= R.wobble ? 'wackelt' : 'kippt';
      this.tally.count(tester.slot, kind);
      return { type: 'result', tester };
    });
  }
}
