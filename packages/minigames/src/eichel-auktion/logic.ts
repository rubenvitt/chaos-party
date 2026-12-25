/**
 * Eichel-Auktion (MG-114) – reine Logik. Runde für Runde liegt etwas Schönes auf dem Baumstumpf.
 * Alle bieten geheim Eicheln aus ihrem eigenen Vorrat, alle zahlen, nur das höchste Gebot
 * bekommt den Schatz. Bieten zwei gleich hoch, bleibt er liegen und wächst.
 */
import { voteMs, VoteRules, type HighlightRule, type VoteScript } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const BIDS = ['nichts', 'wenig', 'viel', 'alles'] as const;
export type Bid = (typeof BIDS)[number];
export type Offers = ReadonlyMap<Slot, Bid | null>;

export const AUKTION_SCRIPT = {
  rounds: 12,
  leadS: 1.4,
  phases: [
    { name: 'bieten', s: 3, ask: true },
    { name: 'zeigen', s: 1.6 },
  ],
} as const satisfies VoteScript<string>;
export const AUKTION_MS = voteMs(AUKTION_SCRIPT);

export const AUKTION_RULES = {
  /** Eicheln je Spieler am Anfang; mehr gibt es nicht. */
  purse: 24,
  /** Eicheln je Gebot, höchstens so viele, wie noch da sind. */
  cost: { nichts: 0, wenig: 1, viel: 3, alles: 6 },
  /** So viel wächst ein Haufen, der liegen bleibt. */
  growth: 2,
  prizes: [4, 4, 4, 4, 4, 5, 5, 5, 5, 6, 6, 7],
} as const;

export type AuktionEvent =
  | { readonly type: 'prize'; readonly value: number }
  | { readonly type: 'sold'; readonly slot: Slot; readonly value: number }
  | { readonly type: 'tie' }
  | { readonly type: 'unsold' };

type Fact = 'schatz' | 'umsonst' | 'schnaeppchen';

export class AuktionLogic extends VoteRules<'bieten' | 'zeigen', Bid, AuktionEvent, Fact> {
  protected readonly highlightRules: readonly HighlightRule[] = [
    {
      kind: 'top',
      stat: 'schatz',
      min: 9,
      text: (n, v) => `${n} ersteigert einen Schatz für ${v}.`,
    },
    { kind: 'top', stat: 'schnaeppchen', text: (n) => `${n} bekommt etwas für eine Eichel.` },
    { kind: 'top', stat: 'umsonst', min: 6, text: (n, v) => `${n} zahlt ${v} Eicheln für nichts.` },
  ];
  /** Wert auf dem Baumstumpf (mit allem, was liegen blieb). */
  prize = 0;
  /** So oft blieb der Schatz schon liegen. */
  stale = 0;
  winner: Slot | null = null;
  offers = new Map<Slot, number>();
  private readonly purses: Map<Slot, number>;
  private readonly order: number[];

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, AUKTION_SCRIPT);
    this.purses = new Map(slots.map((slot) => [slot, AUKTION_RULES.purse]));
    // Gemischt, aber der größte Schatz kommt immer erst am Ende.
    const [best = 10, ...rest] = [...AUKTION_RULES.prizes].reverse();
    this.order = [];
    while (rest.length > 0) this.order.push(...rest.splice(rng.int(0, rest.length - 1), 1));
    this.order.push(best);
  }

  /** Eicheln im Vorrat (für alle sichtbar). */
  purse(slot: Slot): number {
    return this.purses.get(slot) ?? 0;
  }

  /** So viele Eicheln kostet dieses Gebot diesen Platz. */
  price(slot: Slot, bid: Bid | null): number {
    return bid === null ? 0 : Math.min(AUKTION_RULES.cost[bid], this.purse(slot));
  }

  /** Gebote, die sich dieser Platz noch leisten kann. */
  bids(slot: Slot): Bid[] {
    const purse = this.purse(slot);
    return BIDS.filter((_, index) => {
      const before = BIDS[index - 1];
      return before === undefined || AUKTION_RULES.cost[before] < purse;
    });
  }

  menu(slot: Slot) {
    return this.bids(slot).map((id) => {
      const price = this.price(slot, id);
      const label =
        price === 0 ? 'Ich passe' : `${String(price)} ${price === 1 ? 'Eichel' : 'Eicheln'}`;
      return { id, icon: price === 0 ? '✋' : '🌰', label };
    });
  }

  protected prompt(slot: Slot): string {
    return `Du hast ${String(this.purse(slot))} Eicheln.`;
  }

  /** Das höchste Gebot über null, wenn es allein steht (`tie` = zwei gleich hohe). */
  highest(offers: Offers): { slot: Slot | null; tie: boolean } {
    let slot: Slot | null = null;
    let top = 0;
    let tie = false;
    for (const other of this.slots) {
      const price = this.price(other, offers.get(other) ?? null);
      if (price === 0 || price < top) continue;
      tie = price === top;
      [slot, top] = [other, price];
    }
    return { slot: tie ? null : slot, tie };
  }

  protected enter(phase: 'bieten' | 'zeigen'): AuktionEvent[] {
    if (phase === 'bieten') {
      const fresh = this.order[this.round] ?? 0;
      this.prize = this.prize > 0 ? Math.max(this.prize, fresh) + AUKTION_RULES.growth : fresh;
      this.offers = new Map();
      this.winner = null;
      return [{ type: 'prize', value: this.prize }];
    }
    const { winner, prize } = this;
    if (winner !== null) {
      this.stale = 0;
      this.prize = 0;
      return [{ type: 'sold', slot: winner, value: prize }];
    }
    this.stale++;
    return [{ type: [...this.offers.values()].some((offer) => offer > 0) ? 'tie' : 'unsold' }];
  }

  protected decide(_phase: string, picks: Offers): void {
    this.winner = this.highest(picks).slot;
    for (const slot of this.slots) {
      const price = this.price(slot, picks.get(slot) ?? null);
      const bid = picks.get(slot) ?? null;
      if (bid) this.note(slot, BIDS.indexOf(bid) / 3);
      this.offers.set(slot, price);
      this.purses.set(slot, this.purse(slot) - price);
      if (slot !== this.winner) this.tally.count(slot, 'umsonst', price);
      else if (price === 1) this.tally.count(slot, 'schnaeppchen');
    }
    if (this.winner === null) return;
    this.pay(this.winner, this.prize);
    this.tally.peak(this.winner, 'schatz', this.prize);
  }
}
