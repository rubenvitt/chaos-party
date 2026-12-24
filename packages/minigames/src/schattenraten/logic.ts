/**
 * Logik von Schattenraten (rein, MG-097): sechs Dinge in zwei Regalen, eines wirft den Schatten.
 * Solange die Taschenlampe darauf zeigt, sammelt man verdeckt Punkte; mehrere Lampen auf demselben
 * Ding teilen sie sich. In der Mitte der Runde tauschen zwei Dinge den Platz.
 */
import {
  createAim,
  drawSome,
  MatchRules,
  RecallRounds,
  setAimStick,
  stepAim,
  type AimState,
  type HighlightRule,
  type RecallPhase,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

/** Dinge und ihre Doppelgänger: Gleiche Gruppe heißt ähnlicher Umriss. */
export const THINGS = [
  { name: 'Teekanne', twin: 0 },
  { name: 'Gießkanne', twin: 0 },
  { name: 'Tasse', twin: 0 },
  { name: 'Lampe', twin: 1 },
  { name: 'Schirm', twin: 1 },
  { name: 'Pfanne', twin: 2 },
  { name: 'Tennisschläger', twin: 2 },
  { name: 'Gitarre', twin: 2 },
] as const;

/** Plätze im Regal (m, Bildebene): links und rechts je drei übereinander. */
export const PLACES = [-1, 1].flatMap((side) => {
  return [7.1, 4.7, 2.3].map((y) => ({ x: side * 5.1, y }));
});

export const SCHATTEN_RULES = {
  rounds: 7,
  showS: 0.6,
  askS: 4.7,
  solveS: 1.6,
  /** Ab dieser Runde tauschen zwei Dinge den Platz, um diesen Anteil der Zeit. */
  swapFrom: 1,
  swapAt: 0.42,
  swapS: 0.6,
  speed: 10,
  reach: 1.05,
  /** Punkte je Sekunde Licht auf dem richtigen Ding, geteilt durch die Zahl der Lampen. */
  rate: 3,
  /** Die letzten Schatten zählen doppelt. */
  doubleFrom: 5,
  box: { minX: -6.4, maxX: 6.4, minY: 1.2, maxY: 8.2 },
} as const;
const R = SCHATTEN_RULES;

export interface Torch extends AimState {
  /** Gesammelt in dieser Runde (verdeckt bis zum Auflösen). */
  light: number;
  gain: number;
  onRight: boolean;
}

export type SchattenEvent =
  | { readonly type: 'phase'; readonly phase: RecallPhase }
  | { readonly type: 'swap' }
  | { readonly type: 'result'; readonly torch: Torch };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'allein',
    min: 2,
    text: (name, n) => `${name} leuchtet ${n}× ganz allein richtig.`,
  },
  { kind: 'top', stat: 'dunkel', min: 3, text: (name) => `${name} tappt gern im Dunkeln.` },
  { kind: 'top', stat: 'hell', min: 3, text: (name, n) => `${name} erkennt ${n} Schatten sofort.` },
];

export class SchattenLogic extends MatchRules<'allein' | 'dunkel' | 'hell'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly torches: Torch[];
  readonly rounds = new RecallRounds({
    rounds: R.rounds,
    leadS: 0.3,
    showS: () => this.setUp(),
    askS: () => R.askS,
    solveS: R.solveS,
  });
  /** Welches Ding auf welchem Platz steht (Nummern aus `THINGS`). */
  shelf: number[] = [];
  right = 0;
  /** Lage des Schattens, je Runde anders. */
  tilt = 0;
  swap: { readonly a: number; readonly b: number; readonly at: number } | null = null;
  private swapped = true;
  private readonly alone = new Set<Slot>();

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.torches = slots.map((slot, index) => {
      const x = (index - (slots.length - 1) / 2) * 1.2;
      return { ...createAim(slot, x, 2), light: 0, gain: 0, onRight: false };
    });
  }

  override get finished(): boolean {
    return this.rounds.phase === 'ende' || super.finished;
  }

  get factor(): number {
    return this.rounds.round >= R.doubleFrom ? 2 : 1;
  }

  torch(slot: Slot): Torch | undefined {
    return this.torches.find((torch) => torch.slot === slot);
  }

  setStick(slot: Slot, x: number, y: number): void {
    const torch = this.torch(slot);
    if (torch) setAimStick(torch, x, y);
  }

  /** Verzerrung des Schattens: 0 klar, 1 kaum noch zu erkennen. */
  get warp(): number {
    const { phase } = this.rounds;
    if (phase === 'fragen') return this.rounds.share(this.clock.time);
    return 0;
  }

  /** Wo ein Ding gerade steht, auch mitten im Tausch. */
  placeOf(thing: number): { x: number; y: number } {
    const n = this.shelf.indexOf(thing);
    const place = PLACES[n] ?? { x: 0, y: 0 };
    const { swap } = this;
    if (!swap || (n !== swap.a && n !== swap.b)) return place;
    const share = Math.min(1, (this.clock.time - swap.at) / R.swapS);
    const from = PLACES[n === swap.a ? swap.b : swap.a] ?? place;
    const ease = share * share * (3 - 2 * share);
    const lift = Math.sin(share * Math.PI) * (n === swap.a ? 0.8 : -0.8);
    return {
      x: from.x + (place.x - from.x) * ease,
      y: from.y + (place.y - from.y) * ease + lift,
    };
  }

  /** Ding im Lichtkegel, sonst `null`. */
  litBy(torch: AimState): number | null {
    for (const thing of this.shelf) {
      const { x, y } = this.placeOf(thing);
      if (Math.hypot(torch.x - x, torch.y - y) < R.reach) return thing;
    }
    return null;
  }

  step(dt: number): SchattenEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: SchattenEvent[] = [];
    const phase = this.rounds.poll(now);
    if (phase) events.push({ type: 'phase', phase });
    if (phase === 'loesen') events.push(...this.solve());
    for (const torch of this.torches) stepAim(torch, dt, R.speed, R.box);
    if (this.rounds.phase !== 'fragen') return events;
    if (!this.swapped && this.rounds.share(now) >= R.swapAt) {
      this.swapThings(now);
      events.push({ type: 'swap' });
    }
    for (const torch of this.torches) torch.onRight = this.litBy(torch) === this.right;
    const lit = this.torches.filter(({ onRight }) => onRight);
    for (const torch of lit) {
      torch.light += (R.rate * dt) / lit.length;
      if (lit.length > 1) this.alone.delete(torch.slot);
    }
    return events;
  }

  private setUp(): number {
    const { rng } = this;
    const all = THINGS.map((_, thing) => thing);
    this.right = rng.pick(all.filter((thing) => thing !== this.right));
    // Alle Doppelgänger stehen mit im Regal, sonst wäre es zu leicht.
    const { twin } = THINGS[this.right] ?? THINGS[0];
    const twins = all.filter((thing) => THINGS[thing]?.twin === twin);
    const others = drawSome(
      all.filter((thing) => !twins.includes(thing)),
      PLACES.length - twins.length,
      rng,
    );
    this.shelf = drawSome([...twins, ...others], PLACES.length, rng);
    this.tilt = (rng.next() < 0.5 ? -1 : 1) * (0.25 + rng.next() * 0.35);
    this.swap = null;
    this.swapped = this.rounds.round < R.swapFrom;
    this.alone.clear();
    for (const torch of this.torches) {
      Object.assign(torch, { light: 0, gain: 0, onRight: false });
      this.alone.add(torch.slot);
    }
    return R.showS;
  }

  private swapThings(now: number): void {
    this.swapped = true;
    // Meistens wandert das richtige Ding, manchmal zur Täuschung zwei andere.
    const others = PLACES.map((_, n) => n).filter((n) => this.shelf[n] !== this.right);
    const [first = 0, second = 1] = drawSome(others, 2, this.rng);
    const a = this.rng.next() < 0.7 ? this.shelf.indexOf(this.right) : first;
    const [left, right] = [this.shelf[a] ?? 0, this.shelf[second] ?? 0];
    this.shelf[a] = right;
    this.shelf[second] = left;
    this.swap = { a, b: second, at: now };
  }

  private solve(): SchattenEvent[] {
    this.swap = null;
    return this.torches.map((torch) => {
      torch.gain = Math.round(torch.light * this.factor);
      this.board.add(torch.slot, torch.gain);
      if (torch.gain === 0) this.tally.count(torch.slot, 'dunkel');
      else if (this.alone.has(torch.slot)) this.tally.count(torch.slot, 'allein');
      if (torch.light > R.askS * R.rate * 0.4) this.tally.count(torch.slot, 'hell');
      return { type: 'result', torch };
    });
  }
}
