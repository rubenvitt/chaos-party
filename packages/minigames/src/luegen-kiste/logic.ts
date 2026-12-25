/**
 * Lügen-Kiste (MG-117) – reine Logik. Jeder schaut heimlich in seine eigene Kiste und behauptet
 * dann, was darin liegt. Danach urteilt jeder über die Kiste eines anderen (jede Runde ist jemand
 * anders dran): glauben oder zweifeln. Das Klimpern hören alle, es stimmt aber nicht immer.
 */
import { voteMs, VoteRules, type HighlightRule, type VoteScript } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export type Claim = 'gold' | 'plunder';
export type Verdict = 'glauben' | 'zweifeln';

export const KISTE_SCRIPT = {
  rounds: 8,
  leadS: 1.5,
  phases: [
    { name: 'behaupten', s: 2.7, ask: true },
    { name: 'urteilen', s: 2.6, ask: true },
    { name: 'zeigen', s: 1.9 },
  ],
} as const satisfies VoteScript<string>;
export const KISTE_MS = voteMs(KISTE_SCRIPT);

export const KISTE_RULES = {
  goldChance: 0.5,
  /** Wie oft es klimpert, wenn Gold bzw. Plunder darin liegt. */
  rattle: { gold: 0.75, plunder: 0.3 },
  /** Gold behauptet und geglaubt (ob wahr oder nicht). */
  believed: 3,
  /** Ehrlich, aber angezweifelt, oder ehrlich Plunder gesagt. */
  honest: 1,
  /** Beim Lügen erwischt. */
  caught: -2,
  /** Richtig geurteilt. */
  judge: 2,
} as const;

export type KistePhase = 'behaupten' | 'urteilen' | 'zeigen';
export type KisteEvent =
  | { readonly type: 'fresh' }
  | { readonly type: 'claims' }
  | { readonly type: 'open'; readonly liars: readonly Slot[]; readonly fooled: readonly Slot[] };

type Fact = 'erwischt' | 'gelogen' | 'durchschaut';

/** Punkte für eine Behauptung, je nachdem, was drin war und ob sie geglaubt wurde. */
export function claimPoints(claim: Claim | null, truth: Claim, doubted: boolean): number {
  if (claim === null) return 0;
  if (claim === 'plunder') return KISTE_RULES.honest;
  if (!doubted) return KISTE_RULES.believed;
  return truth === 'gold' ? KISTE_RULES.honest : KISTE_RULES.caught;
}

export class KisteLogic extends VoteRules<KistePhase, Claim | Verdict, KisteEvent, Fact> {
  override readonly buttons = true;
  protected readonly highlightRules: readonly HighlightRule[] = [
    {
      kind: 'top',
      stat: 'gelogen',
      min: 2,
      text: (n, v) => `${n} lügt ${v} Mal, und alle glauben es.`,
    },
    {
      kind: 'top',
      stat: 'erwischt',
      min: 2,
      text: (n) => `Die Nase von ${n} wird lang und länger.`,
    },
    {
      kind: 'top',
      stat: 'durchschaut',
      min: 4,
      text: (n) => `${n} lässt sich nicht anschwindeln.`,
    },
  ];
  protected override readonly finaleRounds = 3;
  /** Aus welchen Kisten es geklimpert hat (hören alle). */
  rattles: ReadonlySet<Slot> = new Set();
  /** Behauptungen, sobald alle sie hören. */
  claims: ReadonlyMap<Slot, Claim | null> = new Map();
  verdicts: ReadonlyMap<Slot, Verdict | null> = new Map();
  /** Offene Kisten (nur beim Zeigen). */
  opened: ReadonlyMap<Slot, Claim> = new Map();
  #content = new Map<Slot, Claim>();

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, KISTE_SCRIPT);
  }

  /** Die letzte Kiste zählt sogar dreifach. */
  override get factor(): number {
    return this.last ? 3 : super.factor;
  }

  /** Über wessen Kiste dieser Platz in dieser Runde urteilt. */
  suspect(slot: Slot): Slot {
    const { slots } = this;
    const step = 1 + (Math.max(0, this.round) % Math.max(1, slots.length - 1));
    return slots[(slots.indexOf(slot) + step) % slots.length] ?? slot;
  }

  /** Wer über die Kiste dieses Platzes urteilt. */
  judge(slot: Slot): Slot {
    return this.slots.find((other) => this.suspect(other) === slot) ?? slot;
  }

  /** Inhalt der eigenen Kiste, nur für diesen Platz selbst. */
  contentOf(slot: Slot): Claim {
    return this.#content.get(slot) ?? 'plunder';
  }

  /** So oft wurde dieser Platz schon beim Lügen erwischt (Länge der Nase). */
  nose(slot: Slot): number {
    return this.tally.get(slot, 'erwischt');
  }

  menu(slot: Slot) {
    if (this.phase === 'behaupten') {
      return [
        { id: 'gold' as const, icon: '🪙', label: 'Da ist Gold!' },
        { id: 'plunder' as const, icon: '🧦', label: 'Nur Plunder' },
      ];
    }
    if (this.suspect(slot) === slot) return [];
    return [
      { id: 'glauben' as const, icon: '👍', label: 'Glaub ich' },
      { id: 'zweifeln' as const, icon: '🤨', label: 'Glaub ich nie' },
    ];
  }

  protected prompt(slot: Slot): string {
    if (this.phase === 'behaupten') {
      return this.contentOf(slot) === 'gold' ? 'Bei dir liegt Gold.' : 'Bei dir liegt Plunder.';
    }
    const claim = this.claims.get(this.suspect(slot)) ?? null;
    if (claim === null) return 'Da schweigt jemand.';
    return claim === 'gold' ? 'Da soll Gold drin sein.' : 'Da soll Plunder sein.';
  }

  protected enter(phase: KistePhase): KisteEvent[] {
    if (phase === 'urteilen') return [{ type: 'claims' }];
    if (phase === 'zeigen') {
      const lied = this.slots.filter(
        (slot) => this.claims.get(slot) === 'gold' && this.contentOf(slot) === 'plunder',
      );
      const doubted = (slot: Slot) => this.verdicts.get(this.judge(slot)) === 'zweifeln';
      return [
        {
          type: 'open',
          liars: lied.filter(doubted),
          fooled: lied.filter((slot) => !doubted(slot)).map((slot) => this.judge(slot)),
        },
      ];
    }
    const { rng } = this;
    const { goldChance, rattle } = KISTE_RULES;
    this.#content = new Map(
      this.slots.map((slot) => [slot, rng.next() < goldChance ? 'gold' : 'plunder']),
    );
    this.rattles = new Set(this.slots.filter((slot) => rng.next() < rattle[this.contentOf(slot)]));
    this.claims = new Map();
    this.verdicts = new Map();
    this.opened = new Map();
    return [{ type: 'fresh' }];
  }

  protected decide(phase: KistePhase, picks: ReadonlyMap<Slot, Claim | Verdict | null>): void {
    if (phase === 'behaupten') {
      this.claims = picks as ReadonlyMap<Slot, Claim | null>;
      return;
    }
    this.verdicts = picks as ReadonlyMap<Slot, Verdict | null>;
    this.opened = new Map(this.#content);
    for (const slot of this.slots) {
      const claim = this.claims.get(slot) ?? null;
      const truth = this.contentOf(slot);
      const judge = this.judge(slot);
      const verdict = this.verdicts.get(judge) ?? null;
      const lie = claim !== null && claim !== truth;
      this.pay(slot, claimPoints(claim, truth, verdict === 'zweifeln') * this.factor);
      if (claim === 'gold' && lie) {
        this.tally.count(slot, verdict === 'zweifeln' ? 'erwischt' : 'gelogen');
      }
      if (claim === null || verdict === null || (verdict === 'zweifeln') !== lie) continue;
      this.pay(judge, KISTE_RULES.judge * this.factor);
      this.tally.count(judge, 'durchschaut');
    }
  }
}
