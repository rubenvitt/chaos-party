/**
 * Schere, Stein, Socke (MG-113) – reine Logik. Alle, die noch stehen, werfen geheim ein Zeichen.
 * Wer geschlagen wird und selbst niemanden schlägt, ist raus, bis nur noch einer steht. Die Socke
 * schlägt alles, aber nur, wenn sie allein geworfen wird; danach hängt sie auf der Leine.
 */
import { voteMs, VoteRules, type HighlightRule, type VoteScript } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const SIGNS = ['schere', 'stein', 'papier', 'socke'] as const;
export type Sign = (typeof SIGNS)[number];
export type Throws = ReadonlyMap<Slot, Sign | null>;

export const SOCKE_SCRIPT = {
  rounds: 11,
  leadS: 1.4,
  phases: [
    { name: 'werfen', s: 3.2, ask: true },
    { name: 'zeigen', s: 1.5 },
  ],
} as const satisfies VoteScript<string>;
export const SOCKE_MS = voteMs(SOCKE_SCRIPT);

export const SOCKE_RULES = {
  /** Je Gegner, den man rauswirft. */
  hit: 1,
  /** Zuschlag, wenn es mit dem Zeichen des Tages gelang. */
  star: 1,
  /** Für den Letzten, der noch steht. */
  crown: 3,
  /** So viele Würfe hängt die geworfene Socke auf der Leine. */
  washRounds: 3,
} as const;

const TEXT = {
  schere: { icon: '✌️', label: 'Schere' },
  stein: { icon: '✊', label: 'Stein' },
  papier: { icon: '✋', label: 'Papier' },
  socke: { icon: '🧦', label: 'Socke' },
} as const;
const BEATS = { schere: 'papier', stein: 'schere', papier: 'stein' } as const;

/** Schlägt `a` das Zeichen `b`? Nichts geworfen verliert gegen alles. */
export function beats(a: Sign | null, b: Sign | null, socks: number): boolean {
  if (a === null || a === b) return false;
  if (b === null) return true;
  if (a === 'socke') return socks === 1;
  return b === 'socke' ? socks > 1 : BEATS[a] === b;
}

export type SockeEvent =
  | { readonly type: 'thrown'; readonly out: readonly Slot[]; readonly socks: number }
  | { readonly type: 'crown'; readonly slot: Slot }
  | { readonly type: 'again' };

type Fact = 'krone' | 'socke' | 'treffer' | 'doppelsocke';

export class SockeLogic extends VoteRules<'werfen' | 'zeigen', Sign, SockeEvent, Fact> {
  protected readonly highlightRules: readonly HighlightRule[] = [
    {
      kind: 'top',
      stat: 'krone',
      min: 2,
      text: (n, v) => `${n} bleibt ${v} Mal als Letzter stehen.`,
    },
    { kind: 'top', stat: 'socke', text: (n) => `${n} räumt mit einer Socke alle ab.` },
    { kind: 'top', stat: 'doppelsocke', text: (n) => `${n} war nicht allein mit der Socke.` },
  ];
  protected override readonly finaleRounds = 3;
  /** Wer noch steht. */
  standing: Slot[];
  /** Zeichen des Tages: zählt einen Punkt mehr. */
  star: Sign = 'stein';
  thrown: Throws = new Map();
  out: readonly Slot[] = [];
  private readonly washed = new Map<Slot, number>();

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, SOCKE_SCRIPT);
    this.standing = [...slots];
  }

  override mayVote(slot: Slot): boolean {
    return this.standing.includes(slot);
  }

  /** So viele Würfe hängt die eigene Socke noch auf der Leine (für alle sichtbar). */
  wash(slot: Slot): number {
    return Math.max(0, (this.washed.get(slot) ?? -9) + SOCKE_RULES.washRounds + 1 - this.round);
  }

  menu(slot: Slot) {
    const signs = SIGNS.filter((sign) => sign !== 'socke' || this.wash(slot) === 0);
    return signs.map((id) => {
      const { icon, label } = TEXT[id];
      return { id, icon, label: id === this.star ? `${label} ⭐` : label };
    });
  }

  protected prompt(): string {
    return 'Was wirfst du?';
  }

  /** Wer rausfliegt und wer wie viele Punkte bekommt. */
  outcome(throws: Throws): { out: Slot[]; points: Map<Slot, number> } {
    const { hit, star, crown } = SOCKE_RULES;
    const socks = this.standing.filter((slot) => throws.get(slot) === 'socke').length;
    const sign = (slot: Slot) => throws.get(slot) ?? null;
    const wins = (a: Slot, b: Slot) => beats(sign(a), sign(b), socks);
    const out = this.standing.filter(
      (slot) =>
        this.standing.some((other) => wins(other, slot)) &&
        !this.standing.some((other) => wins(slot, other)),
    );
    const points = new Map<Slot, number>();
    for (const slot of this.standing) {
      const hits = out.filter((other) => wins(slot, other)).length;
      const last = this.standing.length - out.length === 1 && !out.includes(slot);
      const bonus = hits > 0 && sign(slot) === this.star ? star : 0;
      points.set(slot, (hits * hit + bonus + (last ? crown : 0)) * this.factor);
    }
    return { out, points };
  }

  protected enter(phase: 'werfen' | 'zeigen'): SockeEvent[] {
    if (phase === 'werfen') {
      this.star = this.rng.pick(SIGNS.slice(0, 3));
      this.thrown = new Map();
      if (this.standing.length > 1) return [];
      this.standing = [...this.slots];
      return [{ type: 'again' }];
    }
    const socks = this.standing.filter((slot) => this.thrown.get(slot) === 'socke').length;
    this.standing = this.standing.filter((slot) => !this.out.includes(slot));
    const [last] = this.standing;
    const events: SockeEvent[] = [{ type: 'thrown', out: this.out, socks }];
    if (this.standing.length === 1 && last !== undefined)
      events.push({ type: 'crown', slot: last });
    return events;
  }

  protected decide(_phase: string, picks: Throws): void {
    const { out, points } = this.outcome(picks);
    const socks = [...picks].filter(([, sign]) => sign === 'socke').map(([slot]) => slot);
    this.thrown = picks;
    this.out = out;
    for (const slot of socks) {
      this.washed.set(slot, this.round);
      if (socks.length > 1) this.tally.count(slot, 'doppelsocke');
      else if (out.length > 0) this.tally.count(slot, 'socke');
    }
    for (const [slot, value] of points) {
      if (value === 0) continue;
      this.pay(slot, value);
      if (this.standing.length - out.length === 1 && !out.includes(slot)) {
        this.tally.count(slot, 'krone');
      }
    }
  }
}
