/**
 * Floß-Fracht (MG-215) – reine Logik. Jeder belädt geheim seine eigene Ecke: Stein (wertvoll,
 * schwer) oder Feder (wenig wert, leicht). Trägt das Floß zu viele Steine, taucht die schwerste Ecke
 * unter und verliert ihre Fracht. Eine angekündigte Welle macht eine Ecke um einen Stein schwerer.
 * Alle zwei Ladungen kommt ein Hafen, dort ist die Fracht sicher.
 */
import { voteMs, VoteRules, type HighlightRule, type VoteScript } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export type Cargo = 'stein' | 'feder';
export type Cargos = ReadonlyMap<Slot, Cargo | null>;

export const FLOSS_SCRIPT = {
  rounds: 12,
  leadS: 1.5,
  phases: [
    { name: 'laden', s: 2.6, ask: true },
    { name: 'kippen', s: 1.8 },
  ],
} as const satisfies VoteScript<string>;
export const FLOSS_MS = voteMs(FLOSS_SCRIPT);

export const FLOSS_RULES = {
  worth: { stein: 3, feder: 1 },
  /** Ladungen bis zum nächsten Hafen. */
  leg: 2,
  /** So viele Steine trägt das Floß mehr, als Leute darauf stehen. */
  spare: 0,
} as const;

export interface Tilt {
  readonly x: number;
  readonly z: number;
}
export type FlossEvent =
  | { readonly type: 'wave' }
  | { readonly type: 'splash'; readonly slots: readonly Slot[] }
  | { readonly type: 'steady' }
  | { readonly type: 'harbour' };

type Fact = 'steine' | 'nass' | 'hafen';

export class FlossLogic extends VoteRules<'laden' | 'kippen', Cargo, FlossEvent, Fact> {
  override readonly buttons = true;
  protected readonly highlightRules: readonly HighlightRule[] = [
    {
      kind: 'top',
      stat: 'hafen',
      min: 8,
      text: (n, v) => `${n} bringt ${v} Punkte auf einmal heim.`,
    },
    { kind: 'top', stat: 'nass', min: 2, text: (n, v) => `${n} verliert ${v} Mal alles im Fluss.` },
    { kind: 'top', stat: 'steine', min: 5, text: (n, v) => `${n} schleppt ${v} Steine an Bord.` },
  ];
  protected override readonly finaleRounds = 6;
  /** Fracht je Platz seit dem letzten Hafen. */
  readonly loads: Map<Slot, Cargo[]>;
  /** Auf wessen Ecke die nächste Welle drückt (wiegt dort wie ein Stein). */
  wave: Slot | null = null;
  /** Schieflage in Steinen, mit Welle (nur beim Kippen). */
  tilt: Tilt = { x: 0, z: 0 };
  wet: readonly Slot[] = [];
  shown: Cargos = new Map();

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, FLOSS_SCRIPT);
    this.loads = new Map(slots.map((slot) => [slot, []]));
  }

  /** Platz auf dem Floß als Einheitsvektor, gleichmäßig ringsum verteilt. */
  corner(slot: Slot): Tilt {
    const count = this.slots.length;
    const angle = Math.PI * (2 * (this.slots.indexOf(slot) / count) + (count === 3 ? 0.5 : 0.75));
    return { x: Math.cos(angle), z: Math.sin(angle) };
  }

  /** Am letzten Hafen zählt alles dreifach. */
  override get factor(): number {
    return this.round >= this.script.rounds - FLOSS_RULES.leg ? 3 : super.factor;
  }

  /** Legt nach dieser Ladung ein Hafen an? */
  get beforeHarbour(): boolean {
    return this.round % FLOSS_RULES.leg === FLOSS_RULES.leg - 1;
  }

  value(slot: Slot): number {
    const sum = (this.loads.get(slot) ?? []).reduce((n, cargo) => n + FLOSS_RULES.worth[cargo], 0);
    return sum * this.factor;
  }

  stones(slot: Slot): number {
    return (this.loads.get(slot) ?? []).filter((cargo) => cargo === 'stein').length;
  }

  menu() {
    const { stein, feder } = FLOSS_RULES.worth;
    return [
      { id: 'stein' as const, icon: '🪨', label: `Stein, zählt ${String(stein * this.factor)}` },
      { id: 'feder' as const, icon: '🪶', label: `Feder, zählt ${String(feder * this.factor)}` },
    ];
  }

  protected prompt(slot: Slot): string {
    return `Auf dem Floß hast du ${String(this.value(slot))}.`;
  }

  /** So viele Steine trägt das Floß. */
  get capacity(): number {
    return this.slots.length + FLOSS_RULES.spare;
  }

  /** Steine an Bord, mit diesen neuen Ladungen. */
  aboard(cargos: Cargos = new Map()): number {
    const fresh = [...cargos.values()].filter((cargo) => cargo === 'stein').length;
    return this.slots.reduce((sum, slot) => sum + this.stones(slot), fresh);
  }

  /** Schieflage mit diesen neuen Ladungen, und wessen Fracht dabei rutscht. */
  outcome(cargos: Cargos): { tilt: Tilt; wet: Slot[] } {
    const weight = (slot: Slot) =>
      this.stones(slot) + (cargos.get(slot) === 'stein' ? 1 : 0) + (slot === this.wave ? 1 : 0);
    const tilt = this.slots.reduce(
      ({ x, z }, slot) => {
        const corner = this.corner(slot);
        return { x: x + corner.x * weight(slot), z: z + corner.z * weight(slot) };
      },
      { x: 0, z: 0 },
    );
    if (this.aboard(cargos) <= this.capacity) return { tilt, wet: [] };
    const heaviest = Math.max(...this.slots.map(weight));
    return { tilt, wet: this.slots.filter((slot) => weight(slot) === heaviest) };
  }

  protected enter(phase: 'laden' | 'kippen'): FlossEvent[] {
    if (phase === 'laden') {
      if (this.round % FLOSS_RULES.leg === 0)
        for (const load of this.loads.values()) load.length = 0;
      this.wave = this.rng.pick(this.slots);
      this.tilt = { x: 0, z: 0 };
      this.wet = [];
      this.shown = new Map();
      return [{ type: 'wave' }];
    }
    const events: FlossEvent[] = [
      this.wet.length > 0 ? { type: 'splash', slots: this.wet } : { type: 'steady' },
    ];
    if (this.beforeHarbour) events.push({ type: 'harbour' });
    return events;
  }

  protected decide(_phase: string, picks: Cargos): void {
    const { tilt, wet } = this.outcome(picks);
    this.shown = picks;
    this.tilt = tilt;
    this.wet = wet;
    for (const slot of this.slots) {
      const load = this.loads.get(slot);
      const cargo = picks.get(slot) ?? null;
      if (cargo === 'stein') this.tally.count(slot, 'steine');
      if (cargo) load?.push(cargo);
      if (wet.includes(slot) && load) {
        load.length = 0;
        this.tally.count(slot, 'nass');
      }
      if (!this.beforeHarbour) continue;
      const value = this.value(slot);
      if (value > 0) this.pay(slot, value);
      this.tally.peak(slot, 'hafen', value);
    }
  }
}
