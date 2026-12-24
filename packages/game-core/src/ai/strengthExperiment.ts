/**
 * EXP-045 (CHAOS-183), Teil 2: Wie oft gewinnt die KI ganze Partien gegen eine Mensch-Näherung?
 *
 * Jeder Platz ist KI (Live-KI `answerBoardPrompt`, Stärke fest oder dynamisch, optional mit
 * Spielstil) oder Mensch-Näherung (`HUMAN_PROXIES`: schwach, typisch, stark). Beide benutzen die
 * echte Regelmaschine über `simulateGame`. Minispiele würfelt ein Können-Modell aus, das je Spiel
 * am echten Modul gemessen ist (`MINIGAME_SKILL`, Messung in
 * `packages/minigames/src/checks/strengthPlacements.ts`).
 *
 * ```sh
 * EXPERIMENTS=strength pnpm exec vitest run packages/game-core/src/ai/strengthExperiment.test.ts --silent=false
 * ```
 *
 * Näherung: Die „Menschen“ sind Annahmen (Reaktionszeiten aus EXP-004, Können aus EXP-005),
 * keine gemessenen Personen. Kein Spaß-Beweis (Playtest CHAOS-185).
 */
import { DEFAULT_BOARD } from '../board/index.ts';
import { createRng, type Rng } from '../rng.ts';
import { DEFAULT_RULES, RAPID_FIRE_RULE } from '../rules/defaults.ts';
import { ROTATION_SPECS } from '../rules/experimentsM4.ts';
import { RAPID_FIRE_SPEC } from '../rules/experimentsRapidFire.ts';
import { simulateGame } from '../rules/simulate.ts';
import type { GameEvent, GameState, RuleSet, Slot } from '../types.ts';
import {
  DYNAMIC_STRENGTH_START,
  dynamicStanding,
  nextDynamicStrength,
  type DynamicStanding,
} from './dynamic.ts';
import {
  assignBoardAiPersonalities,
  boardAiStyleParams,
  type BoardAiPersonality,
} from './personality.ts';
import { answerBoardPrompt, createBoardAiSeat } from './seat.ts';
import { boardAiStrengthValue, type BoardAiParams, type BoardAiStrength } from './strength.ts';

const SLOTS: readonly Slot[] = [1, 2, 3, 4];

/**
 * Können-Wirkung je Minispiel in Logit-Einheiten (EXP-045, Teil 1): `low` = Abstand Neuling →
 * Normal, `high` = Normal → Profi. P(a vor b) = 1 / (1 + e^(θb − θa)).
 */
export const MINIGAME_SKILL: Readonly<Record<string, { low: number; high: number }>> = {
  schnellfeuer: { low: 2.44, high: 2.86 },
  sockenregen: { low: 1.4, high: 1.32 },
  'pudding-gerangel': { low: 1.01, high: 0.5 },
  wackelturm: { low: 0.59, high: 0.73 },
  'kuckucks-klatsche': { low: 0.72, high: 0.94 },
  'kruemel-kehraus': { low: 0.91, high: 0.67 },
  'toaster-timing': { low: 1.33, high: 1.94 },
  'nussregen-netz': { low: 0.44, high: 0.66 },
  matschmaler: { low: 0.46, high: 0.61 },
  'rasensprenger-rodeo': { low: 1.31, high: 1.08 },
  'schnapp-den-kaese': { low: 0.64, high: 0.55 },
  'eiswuerfel-sumo': { low: 0.91, high: 0.91 },
  'bienenstock-honig': { low: 1.15, high: 1.04 },
  'drei-tueren': { low: 0.03, high: 0.2 },
};

export type HumanLevel = 'schwach' | 'typisch' | 'stark';

/** Mensch-Näherung: Können in Minispielen (0 = Neuling, 1 = Profi) und Verhalten am Brett. */
export interface HumanProxy {
  readonly skill: number;
  readonly board: BoardAiParams;
}

/**
 * Annahmen, unabhängig von den KI-Eckwerten: Reaktionszeiten aus EXP-004 (abgelenkt, typisch,
 * fokussiert; Angegriffene versuchen fast immer zu reagieren), Bedenkzeiten „gemütlich“ und
 * „flott“ aus EXP-011, Können aus EXP-005 (Neuling, Normal, Profi).
 */
export const HUMAN_PROXIES: Readonly<Record<HumanLevel, HumanProxy>> = {
  schwach: {
    skill: 0,
    board: {
      itemUseChance: 0.5,
      smartItemChance: 0.2,
      richestTargetChance: 0.5,
      trophyBuyChance: 0.95,
      trophyPathChance: 0.5,
      avoidTrapChance: 0.3,
      reactionChance: 0.85,
      reactionDelayMs: { medianMs: 2300, sigma: 0.45, minMs: 800 },
      decisionMs: [1500, 4500],
      readyMs: [1500, 4500],
      mashRate: 4,
    },
  },
  typisch: {
    skill: 0.5,
    board: {
      itemUseChance: 0.5,
      smartItemChance: 0.5,
      richestTargetChance: 0.8,
      trophyBuyChance: 1,
      trophyPathChance: 0.8,
      avoidTrapChance: 0.6,
      reactionChance: 0.95,
      reactionDelayMs: { medianMs: 1500, sigma: 0.4, minMs: 600 },
      decisionMs: [1500, 4500],
      readyMs: [1500, 4500],
      mashRate: 6,
    },
  },
  stark: {
    skill: 1,
    board: {
      itemUseChance: 0.6,
      smartItemChance: 0.8,
      richestTargetChance: 1,
      trophyBuyChance: 1,
      trophyPathChance: 0.95,
      avoidTrapChance: 0.9,
      reactionChance: 1,
      reactionDelayMs: { medianMs: 1100, sigma: 0.3, minMs: 500 },
      decisionMs: [800, 2500],
      readyMs: [800, 2500],
      mashRate: 8,
    },
  },
};

export type StrengthSeat =
  | { readonly kind: 'human'; readonly level: HumanLevel }
  /** `strength`: Lobby-Wahl oder eine feste Zahl `s`. */
  | { readonly kind: 'ai'; readonly strength: BoardAiStrength | number };

export interface StrengthMatchOptions {
  readonly rules?: RuleSet;
  readonly rounds?: number;
  /** Spielstile vergeben wie im Server (Standard: ja). */
  readonly styles?: boolean;
  /** Können der KI in Minispielen bei Stärke `s` (Standard: `s`); für Varianten der Eckwerte. */
  readonly aiSkill?: (strength: number) => number;
  /** Regel der dynamischen Stärke am Rundenende (Standard: `nextDynamicStrength`). */
  readonly nextStrength?: (current: number, standing: DynamicStanding | null) => number;
}

/** Für Spiele, die noch nicht gemessen sind: etwa das Mittel der gemessenen. */
const UNMEASURED_SKILL = { low: 0.85, high: 0.75 };

/** Können eines Platzes in einem Minispiel (Logit, Normal = 0). */
export function minigameTheta(minigameId: string, skill: number): number {
  const effect = MINIGAME_SKILL[minigameId] ?? UNMEASURED_SKILL;
  return skill < 0.5 ? (skill * 2 - 1) * effect.low : (skill * 2 - 1) * effect.high;
}

/** Gumbel-Rauschen: Rangfolge nach θ + Rauschen hat genau die Paar-Wahrscheinlichkeiten oben. */
function gumbel(rng: Rng): number {
  return -Math.log(-Math.log(Math.min(1 - 1e-12, Math.max(1e-12, rng.next()))));
}

export interface StrengthMatchSeat {
  readonly slot: Slot;
  readonly seat: StrengthSeat;
  /** Anteil am Sieg (geteilter Platz 1 anteilig). */
  readonly win: number;
  readonly place: number;
  readonly trophies: number;
  readonly coins: number;
  /** Mittlerer Platz in Minispielen. */
  readonly minigamePlace: number;
  /** Stärke `s` am Ende (nur KI). */
  readonly endStrength: number | null;
  readonly personality: BoardAiPersonality | null;
  /** Trophäenkäufe dieses Platzes. */
  readonly trophiesBought: number;
}

export interface StrengthMatch {
  readonly seats: readonly StrengthMatchSeat[];
  readonly durationMs: number;
}

/** Eine Partie; `seats[i]` sitzt auf Platz i + 1. Deterministisch je Seed. */
export function playStrengthMatch(
  seed: number,
  seats: readonly StrengthSeat[],
  options: StrengthMatchOptions = {},
): StrengthMatch {
  const slots = SLOTS.slice(0, seats.length);
  const seatOf = (slot: Slot): StrengthSeat => {
    const seat = seats[slot - 1];
    if (!seat) throw new Error(`Platz ${String(slot)} fehlt`);
    return seat;
  };
  const humans = slots.filter((slot) => seatOf(slot).kind === 'human');
  const ais = slots.filter((slot) => seatOf(slot).kind === 'ai');
  const personalities =
    options.styles === false
      ? new Map<Slot, BoardAiPersonality>()
      : assignBoardAiPersonalities(seed, ais);
  const strength = new Map<Slot, number>();
  for (const slot of ais) {
    const seat = seatOf(slot);
    if (seat.kind !== 'ai') continue;
    const s =
      seat.strength === 'dynamisch'
        ? DYNAMIC_STRENGTH_START
        : typeof seat.strength === 'number'
          ? seat.strength
          : boardAiStrengthValue(seat.strength);
    strength.set(slot, s);
  }
  const streams = new Map(slots.map((slot) => [slot, createBoardAiSeat(seed, slot)]));
  const paramsOf = (slot: Slot): BoardAiParams => {
    const seat = seatOf(slot);
    return seat.kind === 'human'
      ? HUMAN_PROXIES[seat.level].board
      : boardAiStyleParams(strength.get(slot) ?? 0.5, personalities.get(slot));
  };
  const aiSkill = options.aiSkill ?? ((s: number) => s);
  const next = options.nextStrength ?? nextDynamicStrength;
  const luck = createRng((seed ^ 0x3c6e_f372) >>> 0);
  const placeSum = new Map<Slot, number>();
  const bought = new Map<Slot, number>();
  let minigames = 0;

  const onEvent = (event: GameEvent, _at: number, state: GameState): void => {
    if (event.type === 'trophy-bought') {
      bought.set(event.slot, (bought.get(event.slot) ?? 0) + 1);
    } else if (event.type === 'minigame-results' && !event.aborted) {
      minigames += 1;
      for (const entry of event.placements) {
        placeSum.set(entry.slot, (placeSum.get(entry.slot) ?? 0) + entry.place);
      }
    } else if (event.type === 'round-ended') {
      for (const slot of ais) {
        const seat = seatOf(slot);
        if (seat.kind !== 'ai' || seat.strength !== 'dynamisch') continue;
        const standing = dynamicStanding(state, slot, humans);
        strength.set(slot, next(strength.get(slot) ?? 0.5, standing));
      }
    }
  };
  const board = DEFAULT_BOARD;
  const result = simulateGame({
    board,
    // Schnellfeuer wie in der App (`an`): Es kommt in jeder ganzen Partie vor.
    rules: { rapidFire: RAPID_FIRE_RULE, ...(options.rules ?? DEFAULT_RULES) },
    rapidFire: RAPID_FIRE_SPEC,
    rounds: options.rounds ?? 10,
    seed,
    players: slots.length as 2 | 3 | 4,
    minigames: ROTATION_SPECS,
    onEvent,
    minigameScores: (id) =>
      new Map(
        slots.map((slot) => {
          const seat = seatOf(slot);
          const skill =
            seat.kind === 'human'
              ? HUMAN_PROXIES[seat.level].skill
              : aiSkill(strength.get(slot) ?? 0.5);
          return [slot, minigameTheta(id, skill) + gumbel(luck)];
        }),
      ),
    seatAnswer: (prompt, state) => {
      const stream = streams.get(prompt.slot);
      if (!stream) return undefined;
      const remainingMs = prompt.deadline === null ? null : prompt.deadline - state.now;
      const params = paramsOf(prompt.slot);
      return answerBoardPrompt(stream, { prompt, state, board, params, remainingMs });
    },
  });
  const winners = result.ranking.filter((entry) => entry.place === 1).length;
  return {
    durationMs: result.durationMs,
    seats: result.finalPlayers.map((player) => {
      const place = result.ranking.find((entry) => entry.slot === player.slot)?.place ?? 4;
      return {
        slot: player.slot,
        seat: seatOf(player.slot),
        win: place === 1 ? 1 / winners : 0,
        place,
        trophies: player.trophies,
        coins: player.coins,
        minigamePlace: (placeSum.get(player.slot) ?? 0) / Math.max(1, minigames),
        endStrength: strength.get(player.slot) ?? null,
        personality: personalities.get(player.slot) ?? null,
        trophiesBought: bought.get(player.slot) ?? 0,
      };
    }),
  };
}

/** Kennzahlen des ersten Platzes der Aufstellung (`own`) gegen die übrigen. */
export interface StrengthSummary {
  readonly games: number;
  /** Siegquote; vier gleich gute = 0,25. */
  readonly winRate: number;
  /** Trophäen bzw. Münzen: eigener Stand minus Mittel der anderen. */
  readonly trophyGap: number;
  readonly coinGap: number;
  readonly minigamePlace: number;
  readonly minutes: number;
  /** Mittlere Stärke `s` am Ende (nur KI). */
  readonly endStrength: number | null;
}

/** Viele Partien `own` gegen `others`; der Sitz von `own` wechselt je Seed. */
export function runStrengthLineup(
  own: StrengthSeat,
  others: readonly StrengthSeat[],
  seeds: number,
  options: StrengthMatchOptions = {},
): StrengthSummary {
  const total = { win: 0, trophies: 0, coins: 0, place: 0, ms: 0, end: 0 };
  let ended = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const index = seed % (others.length + 1);
    const seats = [...others.slice(0, index), own, ...others.slice(index)];
    const match = playStrengthMatch(seed, seats, options);
    const mine = match.seats[index];
    if (!mine) throw new Error('Platz fehlt');
    const rest = match.seats.filter((entry) => entry !== mine);
    const mean = (pick: (entry: StrengthMatchSeat) => number): number =>
      rest.reduce((sum, entry) => sum + pick(entry), 0) / rest.length;
    total.win += mine.win;
    total.trophies += mine.trophies - mean((entry) => entry.trophies);
    total.coins += mine.coins - mean((entry) => entry.coins);
    total.place += mine.minigamePlace;
    total.ms += match.durationMs;
    if (mine.endStrength !== null) {
      total.end += mine.endStrength;
      ended += 1;
    }
  }
  return {
    games: seeds,
    winRate: total.win / seeds,
    trophyGap: total.trophies / seeds,
    coinGap: total.coins / seeds,
    minigamePlace: total.place / seeds,
    minutes: total.ms / seeds / 60_000,
    endStrength: ended === 0 ? null : total.end / ended,
  };
}
