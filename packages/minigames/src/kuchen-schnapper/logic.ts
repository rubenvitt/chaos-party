/**
 * Kuchen-Schnapper (MG-214) – reine Logik. Eine Torte, alle entscheiden geheim: brav teilen oder
 * schnappen. Schnappt genau einer, hat er alles. Schnappen mehrere, klatscht die Torte auf den
 * Boden und nur die Braven sammeln Krümel. Wer geschnappt hat, trägt Sahne im Gesicht.
 */
import { voteMs, VoteRules, type HighlightRule, type VoteScript } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export type Manner = 'teilen' | 'schnappen';
export type Manners = ReadonlyMap<Slot, Manner | null>;

export const SCHNAPPER_SCRIPT = {
  rounds: 10,
  leadS: 1.4,
  phases: [
    { name: 'waehlen', s: 2.8, ask: true },
    { name: 'zeigen', s: 1.8 },
  ],
} as const satisfies VoteScript<string>;
export const SCHNAPPER_MS = voteMs(SCHNAPPER_SCRIPT);

export const SCHNAPPER_RULES = {
  /** Stücke je Gast: So viel bekommt jeder, wenn alle teilen. */
  sizes: [1, 2, 3],
  finalSize: 4,
  /** Krümel für jeden Braven, wenn die Torte fällt. */
  crumbs: 2,
  /** So dick wird die Sahne höchstens. Je dicker, desto mehr Torte rutscht aus der Hand. */
  creamMax: 3,
} as const;

export type Result = 'geteilt' | 'geschnappt' | 'gefallen' | 'liegen';
export type SchnapperEvent =
  | { readonly type: 'cake'; readonly pieces: number }
  | { readonly type: 'result'; readonly result: Result; readonly slot: Slot | null };

type Fact = 'geschnappt' | 'geteilt' | 'platsch';

export class SchnapperLogic extends VoteRules<'waehlen' | 'zeigen', Manner, SchnapperEvent, Fact> {
  override readonly buttons = true;
  protected readonly highlightRules: readonly HighlightRule[] = [
    {
      kind: 'top',
      stat: 'geschnappt',
      min: 2,
      text: (n, v) => `${n} schnappt sich ${v} ganze Torten.`,
    },
    { kind: 'top', stat: 'platsch', min: 3, text: (n) => `${n} greift ständig daneben.` },
    { kind: 'top', stat: 'geteilt', min: 7, text: (n) => `${n} teilt wirklich fast alles.` },
  ];
  /** Stücke der Torte. */
  pieces = 0;
  shown: Manners = new Map();
  result: Result | null = null;
  private readonly creams = new Map<Slot, number>();

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, SCHNAPPER_SCRIPT);
  }

  /** Dicke der Sahne im Gesicht (sehen alle): je Griff eine Schicht mehr, je Teilen eine weg. */
  cream(slot: Slot): number {
    return this.creams.get(slot) ?? 0;
  }

  /** So viel hält dieser Platz fest, wenn er allein schnappt. */
  grab(slot: Slot): number {
    return Math.ceil(this.pieces / (1 + this.cream(slot)));
  }

  menu(slot: Slot) {
    return [
      { id: 'teilen' as const, icon: '🍰', label: 'Teilen' },
      { id: 'schnappen' as const, icon: '😈', label: `${String(this.grab(slot))} schnappen` },
    ];
  }

  protected prompt(slot: Slot): string {
    return this.cream(slot) > 0 ? 'Sahne an den Fingern!' : 'Teilst du brav?';
  }

  outcome(manners: Manners): { result: Result; points: Map<Slot, number> } {
    const greedy = this.slots.filter((slot) => manners.get(slot) === 'schnappen');
    const kind = this.slots.filter((slot) => manners.get(slot) === 'teilen');
    const points = new Map<Slot, number>();
    if (greedy.length > 1) {
      for (const slot of kind) points.set(slot, SCHNAPPER_RULES.crumbs);
      return { result: 'gefallen', points };
    }
    const [thief] = greedy;
    if (thief !== undefined) {
      const grabbed = this.grab(thief);
      points.set(thief, grabbed);
      // Was aus sahnigen Fingern rutscht, teilen sich die Braven.
      for (const slot of kind) points.set(slot, Math.floor((this.pieces - grabbed) / kind.length));
      return { result: 'geschnappt', points };
    }
    for (const slot of kind) points.set(slot, this.pieces / this.slots.length);
    return { result: kind.length > 0 ? 'geteilt' : 'liegen', points };
  }

  protected enter(phase: 'waehlen' | 'zeigen'): SchnapperEvent[] {
    if (phase === 'zeigen') {
      const slot = this.slots.find((other) => this.shown.get(other) === 'schnappen') ?? null;
      return [{ type: 'result', result: this.result ?? 'liegen', slot }];
    }
    const { sizes, finalSize } = SCHNAPPER_RULES;
    this.pieces = (this.last ? finalSize : this.rng.pick(sizes)) * this.slots.length;
    this.shown = new Map();
    this.result = null;
    return [{ type: 'cake', pieces: this.pieces }];
  }

  protected decide(_phase: string, picks: Manners): void {
    const { result, points } = this.outcome(picks);
    this.shown = picks;
    this.result = result;
    for (const [slot, value] of points) this.pay(slot, value);
    for (const [slot, pick] of picks) {
      const grabs = pick === 'schnappen';
      if (pick) this.note(slot, grabs ? 0.9 : 0.15);
      const cream = this.cream(slot) + (grabs ? 1 : -1);
      this.creams.set(slot, Math.max(0, Math.min(SCHNAPPER_RULES.creamMax, cream)));
      if (pick === 'teilen') this.tally.count(slot, 'geteilt');
      if (!grabs) continue;
      this.tally.count(slot, result === 'geschnappt' ? 'geschnappt' : 'platsch');
    }
  }
}
