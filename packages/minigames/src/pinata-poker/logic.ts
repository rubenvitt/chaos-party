/**
 * Logik von Piñata-Poker (rein, MG-109): Die Piñata schwingt nach gemischter Reihe zu einem Spieler
 * nach dem anderen. Zuhauen gibt mehr, macht sie aber schneller kaputt. Jeder Treffer lässt etwas
 * herausfallen, das meistens, aber nicht immer zum Inhalt passt.
 */
import { MatchRules, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const PINATA_RULES = {
  /**
   * Dauer eines Schwungs, wird im Lauf der Partie kürzer. Lang genug, um Hinweise anzusehen und
   * sich zu entscheiden (CHAOS-266, vorher 1,25 bis 0,95 s).
   */
  beatS: [2.1, 1.7],
  /** In diesem Teil des Schwungs ist die Piñata in Reichweite. */
  hitFrom: 0.22,
  hitTo: 0.94,
  hang: [4, 5],
  hard: { damage: 2, points: 3 },
  soft: { damage: 1, points: 2 },
  /** Wie oft Bienen drin sind und wie oft ein Hinweis stimmt. */
  bees: 0.55,
  honest: 0.9,
  candy: 12,
  sting: 11,
  /** Pause nach dem Platzen: Alle sehen, was herauskam, und freuen sich oder leiden. */
  burstS: 2.6,
  finaleS: 17,
} as const;
const R = PINATA_RULES;

export type Inhalt = 'bonbons' | 'bienen';

export interface Kid {
  readonly slot: Slot;
  /** Letzte Tat (Bild). */
  did: 'hart' | 'sacht' | null;
  didAt: number;
  stungUntil: number;
}

export interface Pinata {
  readonly id: number;
  readonly content: Inhalt;
  readonly strength: number;
  damage: number;
  /** Was bei den Treffern herausfiel. */
  readonly hints: Inhalt[];
}

export type PinataEvent =
  | { readonly type: 'swing'; readonly to: Slot }
  | { readonly type: 'hit'; readonly kid: Kid; readonly hard: boolean; readonly hint: Inhalt }
  | { readonly type: 'miss'; readonly kid: Kid }
  | {
      readonly type: 'burst';
      readonly kid: Kid;
      readonly content: Inhalt;
      readonly points: number;
    }
  | { readonly type: 'fresh' };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'stich', min: 2, text: (name, n) => `${name} weckt ${n}× die Bienen.` },
  {
    kind: 'top',
    stat: 'regen',
    min: 2,
    text: (name, n) => `${name} steht ${n}× im Bonbonregen.`,
  },
  { kind: 'top', stat: 'duck', min: 4, text: (name) => `${name} duckt sich am liebsten weg.` },
];

export class PinataLogic extends MatchRules<'stich' | 'regen' | 'duck'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly kids: Kid[];
  pinata: Pinata;
  /** Zu wem sie gerade schwingt; `null`, solange eine neue aufgehängt wird. */
  target: Slot | null = null;
  beatAt = 0;
  beatS: number = R.beatS[0];
  /** Wer als Nächstes dran ist (für alle sichtbar). */
  readonly queue: Slot[] = [];
  private freshAt = 0.8;
  private serial = 1;
  private acted = false;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, R.finaleS);
    this.kids = slots.map((slot) => ({ slot, did: null, didAt: -9, stungUntil: 0 }));
    this.pinata = this.hang();
  }

  kid(slot: Slot): Kid | undefined {
    return this.kids.find((kid) => kid.slot === slot);
  }

  /** Stand des Schwungs, 0–1. */
  get swing(): number {
    return this.target === null ? 0 : (this.clock.time - this.beatAt) / this.beatS;
  }

  get inReach(): boolean {
    return this.swing >= R.hitFrom && this.swing <= R.hitTo && !this.acted;
  }

  /** Punkte beim Platzen, mit Vorzeichen. */
  prize(content: Inhalt): number {
    return (content === 'bonbons' ? R.candy : -R.sting) * (this.clock.finale ? 2 : 1);
  }

  hit(slot: Slot, hard: boolean): PinataEvent | null {
    const kid = this.kid(slot);
    const now = this.clock.time;
    if (!kid || this.finished || this.target === null) return null;
    if (this.target !== slot || !this.inReach) {
      // Daneben: kostet nichts, sieht aber albern aus.
      if (now < kid.didAt + 0.4) return null;
      Object.assign(kid, { did: hard ? 'hart' : 'sacht', didAt: now });
      return { type: 'miss', kid };
    }
    this.acted = true;
    Object.assign(kid, { did: hard ? 'hart' : 'sacht', didAt: now });
    const { pinata } = this;
    const { damage, points } = hard ? R.hard : R.soft;
    pinata.damage += damage;
    this.board.add(slot, points * (this.clock.finale ? 2 : 1));
    if (pinata.damage < pinata.strength) {
      const other: Inhalt = pinata.content === 'bonbons' ? 'bienen' : 'bonbons';
      const hint = this.rng.next() < R.honest ? pinata.content : other;
      pinata.hints.push(hint);
      return { type: 'hit', kid, hard, hint };
    }
    const prize = this.prize(pinata.content);
    this.board.add(slot, prize);
    if (prize < 0) kid.stungUntil = now + R.burstS;
    this.tally.count(slot, prize < 0 ? 'stich' : 'regen');
    this.target = null;
    this.freshAt = now + R.burstS;
    return { type: 'burst', kid, content: pinata.content, points: prize };
  }

  step(dt: number): PinataEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: PinataEvent[] = [];
    if (this.target === null) {
      if (now < this.freshAt) return events;
      if (this.pinata.damage >= this.pinata.strength) {
        this.pinata = this.hang();
        events.push({ type: 'fresh' });
      }
    } else if (now < this.beatAt + this.beatS) {
      return events;
    } else if (!this.acted) this.tally.count(this.target, 'duck');
    this.next(now);
    if (this.target !== null) events.push({ type: 'swing', to: this.target });
    return events;
  }

  private next(now: number): void {
    if (this.queue.length < 2) this.queue.push(...this.shuffled());
    this.target = this.queue.shift() ?? null;
    this.beatAt = now;
    const [slow, fast] = R.beatS;
    this.beatS = slow + (fast - slow) * Math.min(1, now / 50);
    this.acted = false;
  }

  /** Jeder kommt je Runde einmal dran, aber nie zweimal hintereinander. */
  private shuffled(): Slot[] {
    const slots = this.kids.map(({ slot }) => slot);
    for (let n = slots.length - 1; n > 0; n--) {
      const other = Math.floor(this.rng.next() * (n + 1));
      const [a, b] = [slots[n], slots[other]];
      if (a !== undefined && b !== undefined) [slots[n], slots[other]] = [b, a];
    }
    if (slots[0] === (this.queue.at(-1) ?? this.target) && slots.length > 1) slots.reverse();
    return slots;
  }

  private hang(): Pinata {
    const [min, max] = R.hang;
    const content: Inhalt = this.rng.next() < R.bees ? 'bienen' : 'bonbons';
    return { id: this.serial++, content, strength: this.rng.int(min, max), damage: 0, hints: [] };
  }
}
