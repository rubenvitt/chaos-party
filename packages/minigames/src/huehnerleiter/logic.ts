/**
 * Hühnerleiter (MG-119, „Kleinste Zahl“) – reine Logik. Jedes Huhn sucht sich geheim eine von vier
 * Sprossen. Das Futter kommt von unten: Das unterste Huhn, das **allein** sitzt, frisst am meisten,
 * die nächsten bekommen den Rest. Eine Sprosse hat die alte Henne besetzt, sie teilt nie.
 */
import { voteMs, VoteRules, type HighlightRule, type VoteScript } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const RUNGS = ['1', '2', '3', '4'] as const;
export type Rung = (typeof RUNGS)[number];
export type RungPicks = ReadonlyMap<Slot, Rung | null>;

export const LEITER_SCRIPT = {
  rounds: 8,
  leadS: 1.4,
  phases: [
    { name: 'klettern', s: 3.8, ask: true },
    { name: 'fressen', s: 2 },
  ],
} as const satisfies VoteScript<string>;
export const LEITER_MS = voteMs(LEITER_SCRIPT);

export const LEITER_RULES = {
  /** Körner für das unterste, zweite und dritte Huhn, das allein sitzt. */
  corn: [4, 2, 1],
  /** Wer sich mit anderen auf eine Sprosse drängelt, erwischt nur so viel. */
  crowd: 1,
} as const;

export type LeiterEvent =
  | { readonly type: 'climb' }
  | { readonly type: 'feed'; readonly fed: readonly Slot[]; readonly fallen: readonly Slot[] };

type Fact = 'unten' | 'gedraenge' | 'henne';

export class LeiterLogic extends VoteRules<'klettern' | 'fressen', Rung, LeiterEvent, Fact> {
  protected override readonly aimCounts = true;
  protected readonly highlightRules: readonly HighlightRule[] = [
    { kind: 'top', stat: 'unten', min: 2, text: (n, v) => `${n} sitzt ${v} Mal am vollen Trog.` },
    { kind: 'top', stat: 'henne', text: (n) => `${n} setzt sich auf die alte Henne.` },
    {
      kind: 'top',
      stat: 'gedraenge',
      min: 3,
      text: (n, v) => `${n} kippt ${v} Mal von der Stange.`,
    },
  ];
  protected override readonly finaleRounds = 3;
  /** Sprosse der alten Henne in dieser Runde. */
  hen: Rung = '4';
  shown: RungPicks = new Map();
  /** Satte Hühner von unten nach oben. */
  fed: readonly Slot[] = [];
  private readonly tilted = new Set<Slot>();

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, LEITER_SCRIPT);
  }

  /** Jeder Ruck am Stick ist eine Sprosse; ohne A zählt, wo man am Ende sitzt. */
  override aim(slot: Slot, _x: number, y: number): void {
    const step = y > 0.5 ? 1 : y < -0.5 ? -1 : 0;
    if (step === 0) this.tilted.delete(slot);
    if (step === 0 || this.tilted.has(slot)) return;
    this.tilted.add(slot);
    if (!this.asking) return;
    const next = Number(this.aimOf(slot) ?? 0) + step;
    this.setAim(slot, RUNGS[Math.max(0, Math.min(3, next - 1))] ?? '1');
  }

  menu() {
    return RUNGS.map((id) => {
      const hen = id === this.hen;
      return { id, icon: hen ? '🐔' : '🪜', label: hen ? 'Alte Henne' : `Sprosse ${id}` };
    });
  }

  protected prompt(): string {
    return 'Wo sitzt du allein?';
  }

  /** Wer allein sitzt, von unten nach oben. */
  loners(picks: RungPicks): Slot[] {
    return RUNGS.flatMap((rung) => {
      const here = this.slots.filter((slot) => picks.get(slot) === rung);
      return here.length === 1 && rung !== this.hen ? here : [];
    });
  }

  /** Drängelt sich dieser Platz mit anderen auf einer freien Sprosse? */
  crowded(slot: Slot, picks: RungPicks): boolean {
    const rung = picks.get(slot) ?? null;
    if (rung === null || rung === this.hen) return false;
    return this.slots.some((other) => other !== slot && picks.get(other) === rung);
  }

  corn(place: number): number {
    return (LEITER_RULES.corn[place] ?? 0) * this.factor;
  }

  protected enter(phase: 'klettern' | 'fressen'): LeiterEvent[] {
    if (phase === 'fressen') {
      const fallen = this.slots.filter(
        (slot) => this.shown.get(slot) != null && !this.fed.includes(slot),
      );
      return [{ type: 'feed', fed: this.fed, fallen }];
    }
    this.hen = this.rng.pick(RUNGS);
    this.shown = new Map();
    this.fed = [];
    for (const slot of this.slots) this.setAim(slot, null);
    return [{ type: 'climb' }];
  }

  protected decide(_phase: string, picks: RungPicks): void {
    this.shown = picks;
    this.fed = this.loners(picks);
    for (const slot of this.slots) {
      const place = this.fed.indexOf(slot);
      if (place >= 0) this.pay(slot, this.corn(place));
      else if (this.crowded(slot, picks)) this.pay(slot, LEITER_RULES.crowd * this.factor);
      if (place === 0) this.tally.count(slot, 'unten');
      const rung = picks.get(slot) ?? null;
      if (rung !== null && rung !== this.hen) {
        const free = RUNGS.filter((other) => other !== this.hen);
        this.note(slot, [0.25, 0.65, 0.9][free.indexOf(rung)] ?? 0.5);
      }
      if (place >= 0 || rung === null) continue;
      this.tally.count(slot, rung === this.hen ? 'henne' : 'gedraenge');
    }
  }
}
