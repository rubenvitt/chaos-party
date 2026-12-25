/**
 * Fuchs und Baue (MG-115) – reine Logik. Zweimal geheim: Erst huscht jeder in einen von vier Bauen,
 * dann flüstert jeder dem Fuchs einen Bau zu. Der Fuchs gräbt, wohin die meisten zeigen; seine
 * frische Spur zählt als eine Stimme. Wer dort sitzt, verliert seine Möhren an den Petzer.
 */
import { voteMs, VoteRules, type HighlightRule, type VoteScript } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const DENS = ['links', 'oben', 'rechts', 'unten'] as const;
export type Den = (typeof DENS)[number];
export type DenPicks = ReadonlyMap<Slot, Den | null>;

export const FUCHS_SCRIPT = {
  rounds: 7,
  leadS: 1.4,
  phases: [
    { name: 'verstecken', s: 3.2, ask: true },
    { name: 'petzen', s: 3, ask: true },
    { name: 'zeigen', s: 2.1 },
  ],
} as const satisfies VoteScript<string>;
export const FUCHS_MS = voteMs(FUCHS_SCRIPT);

export const FUCHS_RULES = {
  /** Möhren je Bau, jede Runde neu verteilt. */
  carrots: [2, 3, 4, 6],
  /** Für einen Hinweis, der jemanden erwischt, je Erwischtem. */
  tip: 4,
} as const;

const ICON = { links: '⬅️', oben: '⬆️', rechts: '➡️', unten: '⬇️' } as const;

export type FuchsPhase = 'verstecken' | 'petzen' | 'zeigen';
export type FuchsEvent =
  | { readonly type: 'fresh' }
  | { readonly type: 'dig'; readonly den: Den; readonly caught: readonly Slot[] };

type Fact = 'erwischt' | 'gepetzt' | 'entwischt';

export class FuchsLogic extends VoteRules<FuchsPhase, Den, FuchsEvent, Fact> {
  protected readonly highlightRules: readonly HighlightRule[] = [
    {
      kind: 'top',
      stat: 'entwischt',
      min: 4,
      text: (n) => `${n} schlüpft dem Fuchs fast immer davon.`,
    },
    { kind: 'top', stat: 'gepetzt', min: 2, text: (n, v) => `${n} verpetzt ${v} Hasen.` },
    { kind: 'top', stat: 'erwischt', min: 2, text: (n, v) => `${n} wird ${v} Mal ausgegraben.` },
  ];
  protected override readonly finaleRounds = 3;
  /** Möhren je Bau (links, oben, rechts, unten). */
  carrots: readonly number[] = [0, 0, 0, 0];
  /** Bau mit der frischen Spur. */
  track: Den = 'links';
  /** Wer wo saß und wohin gezeigt hat: erst nach dem Graben gefüllt. */
  shown: { readonly hides: DenPicks; readonly tips: DenPicks; readonly dug: Den } | null = null;
  caught: readonly Slot[] = [];
  #hides: DenPicks = new Map();

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, FUCHS_SCRIPT);
  }

  worth(den: Den | null): number {
    const base = den === null ? 0 : (this.carrots[DENS.indexOf(den)] ?? 0);
    return base * this.factor;
  }

  /** Eigenes Versteck, nur für diesen Platz selbst. */
  hideOf(slot: Slot): Den | null {
    return this.#hides.get(slot) ?? null;
  }

  menu() {
    return DENS.map((id) => ({ id, icon: ICON[id], label: `${String(this.worth(id))} Möhren` }));
  }

  protected prompt(slot: Slot): string {
    if (this.phase === 'verstecken') return 'Wo versteckst du dich?';
    const den = this.hideOf(slot);
    return den ? `Du sitzt ${den}. Tipp?` : 'Wo sitzen die anderen?';
  }

  /** Wohin der Fuchs geht: meiste Hinweise, bei Gleichstand der Bau mit mehr Möhren. */
  dig(tips: DenPicks): Den {
    const votes = DENS.map((den) => {
      const hints = [...tips.values()].filter((tip) => tip === den).length;
      return hints + (den === this.track ? 1 : 0) + this.worth(den) / 100;
    });
    return DENS[votes.indexOf(Math.max(...votes))] ?? 'links';
  }

  outcome(hides: DenPicks, tips: DenPicks) {
    const dug = this.dig(tips);
    const caught = this.slots.filter((slot) => hides.get(slot) === dug);
    const points = new Map<Slot, number>();
    for (const slot of this.slots) {
      const prey = caught.filter((other) => other !== slot).length;
      const tip = tips.get(slot) === dug ? prey * FUCHS_RULES.tip * this.factor : 0;
      points.set(slot, tip + (caught.includes(slot) ? 0 : this.worth(hides.get(slot) ?? null)));
    }
    return { dug, caught, points };
  }

  protected enter(phase: FuchsPhase): FuchsEvent[] {
    if (phase === 'petzen') return [];
    if (phase === 'zeigen') {
      return this.shown ? [{ type: 'dig', den: this.shown.dug, caught: this.caught }] : [];
    }
    const rest: number[] = [...FUCHS_RULES.carrots];
    this.carrots = DENS.map(() => rest.splice(this.rng.int(0, rest.length - 1), 1)[0] ?? 0);
    this.track = this.rng.pick(DENS);
    this.shown = null;
    this.caught = [];
    this.#hides = new Map();
    return [{ type: 'fresh' }];
  }

  protected decide(phase: FuchsPhase, picks: DenPicks): void {
    if (phase === 'verstecken') {
      this.#hides = picks;
      return;
    }
    const { dug, caught, points } = this.outcome(this.#hides, picks);
    this.shown = { hides: this.#hides, tips: picks, dug };
    this.caught = caught;
    for (const [slot, value] of points) {
      this.pay(slot, value);
      if (caught.includes(slot)) this.tally.count(slot, 'erwischt');
      else if (this.#hides.get(slot)) this.tally.count(slot, 'entwischt');
      const prey = caught.filter((other) => other !== slot).length;
      if (picks.get(slot) === dug && prey > 0) this.tally.count(slot, 'gepetzt', prey);
    }
  }
}
