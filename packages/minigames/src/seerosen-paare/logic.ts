/**
 * Logik von Seerosen-Paare (rein, MG-096): ein Teich mit 6 × 4 Seerosen, je zwei gleiche. Man hüpft
 * von Blatt zu Blatt; wer kurz stehen bleibt, öffnet die Rose für alle sichtbar. Passt sie zu einer
 * offenen (eigenen oder fremden), gehört das Paar ihm. Gefundene Paare wachsen woanders neu nach.
 */
import { drawSome, MatchRules, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const ROSEN_RULES = {
  cols: 6,
  rows: 4,
  kinds: 12,
  /** So viele Paare gewinnen. */
  goal: 7,
  hopS: 0.26,
  /** Mit gehaltenem Stick geht es erst nach dieser Pause weiter. */
  restS: 0.09,
  /** So lange muss man stehen bleiben, bis die Rose aufgeht. */
  openS: 0.4,
  /** So lange bleibt eine Rose ohne Partner noch zu sehen. */
  closeS: 0.9,
  growS: 1.6,
  frogS: [4.5, 7],
  swapS: 1.1,
  stickOn: 0.5,
} as const;
const R = ROSEN_RULES;

export interface Rose {
  readonly id: number;
  kind: number;
  col: number;
  row: number;
  /** Wem sie gerade offen steht. */
  openFor: Slot | null;
  /** Geht dann wieder zu (0 = bleibt offen). */
  closeAt: number;
  /** Bis dahin wächst sie nach und ist nur ein Blatt. */
  growUntil: number;
}

export interface Frogger {
  readonly slot: Slot;
  col: number;
  row: number;
  fromCol: number;
  fromRow: number;
  landAt: number;
  heading: number;
  stickX: number;
  stickY: number;
  /** Auf diesem Blatt ist die Rose schon aufgegangen. */
  opened: boolean;
  /** Eigene erste Rose (Kennung). */
  first: number | null;
}

export interface FrogSwap {
  readonly a: Rose;
  readonly b: Rose;
  readonly at: number;
}

export type RosenEvent =
  | { readonly type: 'hop' | 'bonk'; readonly who: Frogger }
  | { readonly type: 'open'; readonly who: Frogger; readonly rose: Rose }
  | {
      readonly type: 'pair';
      readonly who: Frogger;
      readonly roses: readonly [Rose, Rose];
      readonly from: Slot | null;
    }
  | { readonly type: 'frog'; readonly swap: FrogSwap };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'klau',
    min: 1,
    text: (name, n) => `${name} schnappt anderen ${n}× das Paar weg.`,
  },
  { kind: 'top', stat: 'offen', min: 12, text: (name, n) => `${name} öffnet ${n} Seerosen.` },
  { kind: 'last', stat: 'paar', text: (name) => `${name} findet das letzte Paar.` },
];

export class RosenLogic extends MatchRules<'klau' | 'offen' | 'paar'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly roses: Rose[];
  readonly froggers: Frogger[];
  swap: FrogSwap | null = null;
  winner: Slot | null = null;
  private frogAt: number;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    const kinds = Array.from({ length: R.kinds * 2 }, (_, n) => n >> 1);
    this.roses = drawSome(kinds, kinds.length, rng).map((kind, id) => ({
      ...{ id, kind, col: id % R.cols, row: Math.floor(id / R.cols) },
      ...{ openFor: null, closeAt: 0, growUntil: 0 },
    }));
    const corners = [
      [0, 0],
      [R.cols - 1, R.rows - 1],
      [R.cols - 1, 0],
      [0, R.rows - 1],
    ] as const;
    this.froggers = slots.map((slot, index) => {
      const [col, row] = corners[index] ?? [2, 2];
      return {
        ...{ slot, col, row, fromCol: col, fromRow: row, landAt: 0, heading: 0 },
        ...{ stickX: 0, stickY: 0, opened: false, first: null },
      };
    });
    this.frogAt = 5;
  }

  override get finished(): boolean {
    return this.winner !== null || super.finished;
  }

  frogger(slot: Slot): Frogger | undefined {
    return this.froggers.find((frogger) => frogger.slot === slot);
  }

  roseAt(col: number, row: number): Rose | undefined {
    return this.roses.find((rose) => rose.col === col && rose.row === row);
  }

  isOpen(rose: Rose): boolean {
    return rose.openFor !== null;
  }

  setStick(slot: Slot, x: number, y: number): void {
    const frogger = this.frogger(slot);
    if (frogger) [frogger.stickX, frogger.stickY] = [x, y];
  }

  step(dt: number): RosenEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: RosenEvent[] = [];
    for (const rose of this.roses) {
      if (rose.closeAt > 0 && now >= rose.closeAt) this.close(rose);
    }
    for (const who of this.froggers) {
      if (now < who.landAt) continue;
      const hop = this.hop(who, now);
      if (hop) events.push(hop);
      else if (!who.opened && now >= who.landAt + R.openS) events.push(...this.open(who, now));
      if (this.winner !== null) break;
    }
    events.push(...this.frog(now));
    return events;
  }

  private hop(who: Frogger, now: number): RosenEvent | null {
    const { stickX, stickY } = who;
    if (Math.hypot(stickX, stickY) < R.stickOn || now < who.landAt + R.restS) return null;
    const wide = Math.abs(stickX) > Math.abs(stickY);
    const [dc, dr] = wide ? [Math.sign(stickX), 0] : [0, Math.sign(stickY)];
    who.heading = Math.atan2(dc, dr);
    const [col, row] = [who.col + dc, who.row + dr];
    if (!this.roseAt(col, row)) return null;
    who.fromCol = who.col;
    who.fromRow = who.row;
    who.landAt = now + R.hopS;
    // Besetzt: hoch und wieder zurück auf das eigene Blatt.
    if (this.froggers.some((other) => other !== who && other.col === col && other.row === row)) {
      return { type: 'bonk', who };
    }
    who.col = col;
    who.row = row;
    who.opened = false;
    return { type: 'hop', who };
  }

  private open(who: Frogger, now: number): RosenEvent[] {
    const rose = this.roseAt(who.col, who.row);
    const moving = this.swap && (rose === this.swap.a || rose === this.swap.b);
    if (!rose || moving || now < rose.growUntil) return [];
    who.opened = true;
    // Steht hier schon eine offene Rose, gibt es nichts mehr aufzudecken.
    if (this.isOpen(rose)) return [];
    this.tally.count(who.slot, 'offen');
    const events: RosenEvent[] = [{ type: 'open', who, rose }];
    const partner = this.roses.find(
      (other) => other !== rose && other.kind === rose.kind && this.isOpen(other),
    );
    if (partner) {
      events.push(this.pair(who, rose, partner, now));
      return events;
    }
    rose.openFor = who.slot;
    const first = this.roses.find(({ id }) => id === who.first);
    if (!first) {
      who.first = rose.id;
      return events;
    }
    first.closeAt = rose.closeAt = now + R.closeS;
    who.first = null;
    return events;
  }

  private pair(who: Frogger, rose: Rose, partner: Rose, now: number): RosenEvent {
    const { slot } = who;
    const from = partner.openFor === slot ? null : partner.openFor;
    if (from !== null) this.tally.count(slot, 'klau');
    this.tally.count(slot, 'paar');
    if (this.board.add(slot, 1) >= R.goal) this.winner = slot;
    // Die eigene erste Rose bleibt offen, wenn sie nicht zum Paar gehört.
    for (const other of this.froggers) if (other.first === partner.id) other.first = null;
    const event: RosenEvent = { type: 'pair', who, roses: [{ ...rose }, { ...partner }], from };
    this.regrow(rose, partner, now);
    return event;
  }

  /** Beide Rosen gehen unter; dasselbe Paar wächst, vermischt mit zwei anderen, neu nach. */
  private regrow(rose: Rose, partner: Rose, now: number): void {
    const closed = this.roses.filter((other) => {
      return other !== rose && other !== partner && !this.isOpen(other) && !this.taken(other);
    });
    const others = drawSome(closed, 2, this.rng);
    for (const [n, old] of [rose, partner].entries()) {
      const other = others[n];
      if (other) [old.kind, other.kind] = [other.kind, old.kind];
      old.growUntil = now + R.growS;
      this.close(old);
      if (other) other.growUntil = now + R.growS;
    }
  }

  private taken(rose: Rose): boolean {
    return this.froggers.some(({ col, row }) => col === rose.col && row === rose.row);
  }

  private close(rose: Rose): void {
    rose.openFor = null;
    rose.closeAt = 0;
  }

  /** Der Frosch vertauscht sichtbar zwei geschlossene Rosen, auf denen niemand steht. */
  private frog(now: number): RosenEvent[] {
    const { swap } = this;
    if (swap && now >= swap.at + R.swapS) {
      const { a, b } = swap;
      [a.col, b.col] = [b.col, a.col];
      [a.row, b.row] = [b.row, a.row];
      this.swap = null;
      const [min, max] = R.frogS;
      this.frogAt = now + min + this.rng.next() * (max - min);
    }
    if (this.swap || now < this.frogAt) return [];
    const free = this.roses.filter((rose) => {
      return !this.isOpen(rose) && !this.taken(rose) && now >= rose.growUntil;
    });
    const [a, b] = drawSome(free, 2, this.rng);
    if (!a || !b) return [];
    this.swap = { a, b, at: now };
    return [{ type: 'frog', swap: this.swap }];
  }

  /** Wo eine Rose gerade schwimmt (Spalte und Reihe, beim Tausch dazwischen). */
  place(rose: Rose): { col: number; row: number } {
    const { swap } = this;
    if (!swap || (rose !== swap.a && rose !== swap.b)) return rose;
    const other = rose === swap.a ? swap.b : swap.a;
    const share = Math.min(1, (this.clock.time - swap.at) / R.swapS);
    const ease = share * share * (3 - 2 * share);
    const side = Math.sin(share * Math.PI) * (rose === swap.a ? 0.3 : -0.3);
    return {
      col: rose.col + (other.col - rose.col) * ease + side,
      row: rose.row + (other.row - rose.row) * ease + side,
    };
  }
}
