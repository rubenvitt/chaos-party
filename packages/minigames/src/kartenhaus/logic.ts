/**
 * Logik des Kartenhauses (rein, MG-074): Je Platz wächst ein Haus aus Kartenzelten, unten vier, oben
 * eins. Die Hand zittert mal mehr, mal weniger; wer beim Zittern anlegt, macht das Haus wacklig. Ein
 * Nieser rüttelt an allen Häusern. Fertige Stockwerke sind sicher.
 */
import { Cooldown, MatchRules, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const KARTEN_RULES = {
  /** Zelte je Stockwerk; ein Zelt zählt so viel wie sein Stockwerk. */
  floors: [4, 3, 2, 1],
  /** Für ein fertiges Haus. */
  roof: 4,
  restS: 1,
  /** Wackeln durch zittriges Anlegen, Beruhigen je s, einstürzen ab 1. */
  shaky: 1.7,
  calm: 0.08,
  /** Nieser: Pause, erste Erlaubnis, Anlauf („Haaa…“), Rütteln bei anderen und bei sich. */
  sneezeRestS: 11,
  sneezeFromS: 6,
  chargeS: 1.1,
  sneeze: 0.5,
  own: 0.18,
  /** Frisch gelegte Karten stehen noch nicht fest und fliegen beim Niesen weg. */
  settleS: 1.3,
  /** Zittern: zwei Schwingungen (s). */
  waves: [2.9, 1.7],
} as const;

export interface CardHouse {
  readonly slot: Slot;
  /** Fertige Häuser, fertige Stockwerke im aktuellen und Zelte im offenen Stockwerk. */
  houses: number;
  floor: number;
  tents: number;
  wobble: number;
  readyAt: number;
  lastAt: number;
  sneezeAt: number | null;
  readonly sneezer: Cooldown;
  readonly phase: readonly [number, number];
}

export type KartenEvent =
  | { readonly type: 'place' | 'shaky' | 'floor' | 'house'; readonly slot: Slot }
  | { readonly type: 'charge' | 'sneeze'; readonly slot: Slot }
  | { readonly type: 'crash'; readonly slot: Slot; readonly lost: number };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'umgeniest', min: 1, text: (n, c) => `${n} niest ${c} Stockwerke um.` },
  { kind: 'top', stat: 'ruhig', min: 8, text: (n, c) => `${n} legt ${c} Karten ganz ruhig an.` },
  { kind: 'top', stat: 'sturz', min: 2, text: (n, c) => `${n} sieht ${c}× alles einstürzen.` },
];

export class KartenLogic extends MatchRules<'umgeniest' | 'ruhig' | 'sturz'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly tables: CardHouse[];

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    const { sneezeRestS } = KARTEN_RULES;
    this.tables = slots.map((slot) => ({
      slot,
      ...{ houses: 0, floor: 0, tents: 0, wobble: 0, readyAt: 0, lastAt: -9 },
      sneezeAt: null,
      sneezer: new Cooldown(sneezeRestS),
      phase: [rng.next() * 9, rng.next() * 9],
    }));
  }

  table(slot: Slot): CardHouse | undefined {
    return this.tables.find((table) => table.slot === slot);
  }

  /** Zittern der Hand, 0 = ganz ruhig, 1 = wild. */
  tremor({ phase }: CardHouse, at = this.clock.time): number {
    const [slow, fast] = KARTEN_RULES.waves;
    const wave =
      Math.sin(((at + phase[0]) / slow) * Math.PI * 2) * 0.62 +
      Math.sin(((at + phase[1]) / fast) * Math.PI * 2) * 0.38;
    return Math.max(0, Math.min(1, 0.44 + wave * 0.62));
  }

  canSneeze(table: CardHouse): boolean {
    const now = this.clock.time;
    return now >= KARTEN_RULES.sneezeFromS && table.sneezeAt === null && table.sneezer.ready(now);
  }

  place(slot: Slot): KartenEvent | null {
    const table = this.table(slot);
    const now = this.clock.time;
    if (!table || this.finished || now < table.readyAt || table.sneezeAt !== null) return null;
    const R = KARTEN_RULES;
    const tremor = this.tremor(table);
    table.readyAt = now + R.restS;
    table.lastAt = now;
    table.wobble += tremor * tremor * R.shaky;
    if (table.wobble >= 1) return this.crash(table);
    if (tremor < 0.25) this.tally.count(slot, 'ruhig');
    table.tents++;
    this.board.add(slot, table.floor + 1);
    if (table.tents < (R.floors[table.floor] ?? 1)) {
      return { type: tremor > 0.55 ? 'shaky' : 'place', slot };
    }
    table.tents = 0;
    table.wobble *= 0.5;
    table.floor++;
    if (table.floor < R.floors.length) return { type: 'floor', slot };
    Object.assign(table, { floor: 0, wobble: 0, houses: table.houses + 1 });
    this.board.add(slot, R.roof);
    return { type: 'house', slot };
  }

  sneeze(slot: Slot): KartenEvent | null {
    const table = this.table(slot);
    if (!table || this.finished || !this.canSneeze(table)) return null;
    table.sneezer.trigger(this.clock.time);
    table.sneezeAt = this.clock.time + KARTEN_RULES.chargeS;
    return { type: 'charge', slot };
  }

  step(dt: number): KartenEvent[] {
    if (this.finished) return [];
    const events: KartenEvent[] = [];
    this.clock.tick(dt);
    for (const table of this.tables) {
      table.wobble = Math.max(0, table.wobble - KARTEN_RULES.calm * dt);
      if (table.sneezeAt === null || this.clock.time < table.sneezeAt) continue;
      table.sneezeAt = null;
      events.push({ type: 'sneeze', slot: table.slot });
      for (const other of this.tables) this.blast(other, table.slot, events);
    }
    return events;
  }

  private blast(table: CardHouse, by: Slot, events: KartenEvent[]): void {
    const R = KARTEN_RULES;
    const own = table.slot === by;
    table.wobble += own ? R.own : R.sneeze;
    const loose = !own && table.tents > 0 && this.clock.time - table.lastAt < R.settleS;
    if (table.wobble < 1 && !loose) return;
    if (table.wobble < 1) {
      // Nur die frische Karte fliegt davon.
      table.tents--;
      this.board.add(table.slot, -(table.floor + 1));
      events.push({ type: 'crash', slot: table.slot, lost: 1 });
      return;
    }
    if (!own && table.tents > 0) this.tally.count(by, 'umgeniest');
    events.push(this.crash(table));
  }

  /** Das offene Stockwerk stürzt ein. */
  private crash(table: CardHouse): KartenEvent {
    const { slot, tents } = table;
    this.board.add(slot, -tents * (table.floor + 1));
    table.tents = 0;
    table.wobble = 0.2;
    table.readyAt = Math.max(table.readyAt, this.clock.time + KARTEN_RULES.restS);
    if (tents > 0) this.tally.count(slot, 'sturz');
    return { type: 'crash', slot, lost: tents };
  }
}
