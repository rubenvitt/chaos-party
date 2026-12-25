/**
 * Kuchenmarkt (MG-116) – reine Logik. Jeder schreibt geheim einen Preis auf sein Schild. Die
 * Kundschaft (alle sehen, wie viele kommen) kauft zuerst am billigsten Stand, bis dort nichts mehr
 * liegt, dann am nächsten. Zu teuer bleibt liegen, zu billig bringt kaum etwas.
 */
import { voteMs, VoteRules, type HighlightRule, type VoteScript } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const PRICES = ['spottbillig', 'guenstig', 'stolz', 'frech'] as const;
export type Price = (typeof PRICES)[number];
export type PriceTags = ReadonlyMap<Slot, Price | null>;

export const MARKT_SCRIPT = {
  rounds: 7,
  leadS: 1.4,
  phases: [
    { name: 'preis', s: 4, ask: true },
    { name: 'verkauf', s: 3 },
  ],
} as const satisfies VoteScript<string>;
export const MARKT_MS = voteMs(MARKT_SCRIPT);

export const MARKT_RULES = {
  coins: { spottbillig: 2, guenstig: 3, stolz: 4, frech: 6 },
  /** Kuchen je Stand und Runde. */
  stock: 3,
} as const;

export type MarktEvent =
  | { readonly type: 'crowd'; readonly customers: number }
  | { readonly type: 'sale'; readonly soldOut: readonly Slot[] };

type Fact = 'ausverkauft' | 'sitzen' | 'frech';

export class MarktLogic extends VoteRules<'preis' | 'verkauf', Price, MarktEvent, Fact> {
  protected readonly highlightRules: readonly HighlightRule[] = [
    {
      kind: 'top',
      stat: 'frech',
      min: 2,
      text: (n, v) => `${n} verkauft ${v} völlig überteuerte Kuchen.`,
    },
    { kind: 'top', stat: 'ausverkauft', min: 2, text: (n, v) => `${n} ist ${v} Mal ausverkauft.` },
    { kind: 'top', stat: 'sitzen', min: 6, text: (n, v) => `${n} muss ${v} Kuchen selbst essen.` },
  ];
  customers = 0;
  tags: PriceTags = new Map();
  /** Käufe in Reihenfolge der Schlange. */
  queue: readonly Slot[] = [];

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, MARKT_SCRIPT);
  }

  coins(price: Price): number {
    return MARKT_RULES.coins[price] * this.factor;
  }

  menu() {
    return PRICES.map((id) => ({ id, icon: '🍰', label: `${String(this.coins(id))} Münzen` }));
  }

  protected prompt(): string {
    return `${String(this.customers)} Gäste. Dein Preis?`;
  }

  /** Wer in welcher Reihenfolge verkauft: billig zuerst, gleiche Preise wechseln sich ab. */
  sell(tags: PriceTags): Slot[] {
    const queue: Slot[] = [];
    for (const price of PRICES) {
      const stalls = this.slots.filter((slot) => tags.get(slot) === price);
      // Bei gleichem Preis beginnt jede Runde ein anderer Stand.
      const start = Math.max(0, this.round) % Math.max(1, stalls.length);
      const turns = [...stalls.slice(start), ...stalls.slice(0, start)];
      for (let n = 0; n < MARKT_RULES.stock; n++) queue.push(...turns);
    }
    return queue.slice(0, this.customers);
  }

  protected enter(phase: 'preis' | 'verkauf'): MarktEvent[] {
    if (phase === 'preis') {
      const most = this.slots.length * MARKT_RULES.stock;
      this.customers = this.rng.int(Math.ceil(most * 0.35), most - 1);
      this.tags = new Map();
      this.queue = [];
      return [{ type: 'crowd', customers: this.customers }];
    }
    const soldOut = this.slots.filter((slot) => this.sold(slot) === MARKT_RULES.stock);
    return [{ type: 'sale', soldOut }];
  }

  sold(slot: Slot): number {
    return this.queue.filter((seller) => seller === slot).length;
  }

  protected decide(_phase: string, picks: PriceTags): void {
    this.tags = picks;
    this.queue = this.sell(picks);
    for (const slot of this.slots) {
      const price = picks.get(slot) ?? null;
      const sold = this.sold(slot);
      if (price === null) continue;
      this.pay(slot, sold * this.coins(price));
      if (price === 'frech') this.tally.count(slot, 'frech', sold);
      if (sold === MARKT_RULES.stock) this.tally.count(slot, 'ausverkauft');
      else this.tally.count(slot, 'sitzen', MARKT_RULES.stock - sold);
    }
  }
}
