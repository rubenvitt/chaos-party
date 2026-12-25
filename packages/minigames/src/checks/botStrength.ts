/**
 * Stärke-Kennzahl der KI-Bots (CHAOS-180, ADR-020 §4): Bot-Partien mit vier KI-Plätzen, zwei
 * mit der höheren und zwei mit der niedrigeren Stärke, die Sitze wechseln je Seed. Gemessen
 * wird auf dem **echten** Minispiel-Modul über die Laufzeit (Bots als KI-Plätze, gleicher
 * Eingang wie Controller), headless.
 *
 * Spiele mit geheimer Wahl (`info.secretChoice`) messen stattdessen **einen** stärkeren gegen
 * drei schwächere Plätze (`lineup: 'allein'`, CHAOS-243): Im Duell 2 gegen 2 kollidieren die
 * beiden gleich klugen Bots spieltheoretisch an derselben Tür (EXP-043).
 *
 * Spiele „Einer gegen alle“ laufen mit Aufstellung (`lineup: 'seiten'`, CHAOS-110): Mal ist die
 * Einzelne stark und die anderen schwach, mal umgekehrt. Gewertet wird die Seite. Bei „Zwei gegen
 * zwei“ (CHAOS-111) spielt ein starkes Paar gegen ein schwaches, die Paare wechseln je Seed. Koop
 * (CHAOS-112) misst wie jeder gegen jeden: Am Ende zählt, wer am meisten beigetragen hat.
 *
 * Bot gegen Bot ist eine Näherung: Sie zeigt, dass die Stärke wirkt, nicht, wie sich die KI
 * gegen Menschen anfühlt (CHAOS-183, CHAOS-185).
 */
import {
  teamOf,
  type MinigameBotStyle,
  type MinigameTeams,
  type Slot,
} from '@chaos-party/minigame-sdk';
import type { MinigameModule } from '@chaos-party/minigame-sdk/babylon';
import { runMinigameHeadless } from '@chaos-party/minigame-sdk/testing';
import { getMinigameModule } from '../index.ts';

/** `duell`: zwei stärkere gegen zwei schwächere; `allein`: einer gegen drei; `seiten`: Teams. */
export type BotStrengthLineup = 'duell' | 'allein' | 'seiten';

export interface BotStrengthDuel {
  readonly id: string;
  readonly lineup: BotStrengthLineup;
  readonly high: number;
  readonly low: number;
  readonly seeds: number;
  /**
   * Siegquote der stärkeren Plätze (geteilte Siege anteilig). Kein Unterschied = fairer Anteil:
   * 0,5 im Duell und nach Seiten, 0,25 allein.
   */
  readonly highWins: number;
  /** Mittlere Punkte je Platz der stärkeren bzw. schwächeren Seite (`seiten`: Summe je Seite). */
  readonly highScore: number;
  readonly lowScore: number;
}

export async function botStrengthDuel(
  id: string,
  high: number,
  low: number,
  seeds: number,
  lineup: BotStrengthLineup = 'duell',
): Promise<BotStrengthDuel> {
  const module = getMinigameModule(id);
  if (!module) throw new Error(`Minispiel ${id} fehlt`);
  if (lineup === 'seiten') return sideStrengthDuel(id, module, high, low, seeds);
  const slots: readonly Slot[] = [1, 2, 3, 4];
  let wins = 0;
  let highTotal = 0;
  let lowTotal = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const strong = (index: number) =>
      lineup === 'duell' ? (index + seed) % 2 === 0 : index === seed % slots.length;
    const strengths = slots.map((_, index) => (strong(index) ? high : low));
    const run = await runMinigameHeadless(module, {
      players: 4,
      seed,
      bots: slots.map((slot, index) => ({ slot, strength: strengths[index] ?? low })),
    });
    const placements = run.outcome?.result.placements;
    if (!placements) throw new Error(`${id}: kein Ergebnis (Seed ${seed})`);
    const isHigh = (slot: Slot) => strengths[slot - 1] === high;
    const winners = placements.filter((entry) => entry.place === 1);
    for (const winner of winners) if (isHigh(winner.slot)) wins += 1 / winners.length;
    for (const entry of placements) {
      if (isHigh(entry.slot)) highTotal += entry.score;
      else lowTotal += entry.score;
    }
  }
  const highSeats = lineup === 'duell' ? 2 : 1;
  return {
    id,
    lineup,
    high,
    low,
    seeds,
    highWins: wins / seeds,
    highScore: highTotal / seeds / highSeats,
    lowScore: lowTotal / seeds / (slots.length - highSeats),
  };
}

/** Aufstellung 1 gegen 3 mit `solo` allein. */
export function soloTeams(solo: Slot, slots: readonly Slot[] = [1, 2, 3, 4]): MinigameTeams {
  const rest = slots.filter((slot) => slot !== solo);
  const layout = rest.length === 3 ? '1v3' : rest.length === 2 ? '1v2' : '1v1';
  return { form: '1v3', layout, teams: [[solo], rest], soloAdvantage: layout === '1v2' };
}

/** Aufstellung 2 gegen 2; `turn` wechselt, wer mit wem spielt. */
export function pairTeams(turn: number): MinigameTeams {
  const partner: Slot = turn % 3 === 0 ? 2 : turn % 3 === 1 ? 3 : 4;
  const rest = ([2, 3, 4] as const).filter((slot) => slot !== partner);
  const teams = [[1, partner] as const, rest] as const;
  return { form: '2v2', layout: '2v2', teams, soloAdvantage: false };
}

/** Starke Seite gegen schwache; je Seed wechseln Seite und Platz der Einzelnen. */
async function sideStrengthDuel(
  id: string,
  module: MinigameModule,
  high: number,
  low: number,
  seeds: number,
): Promise<BotStrengthDuel> {
  const slots: readonly Slot[] = [1, 2, 3, 4];
  const paired = module.info.teamPlay?.form === '2v2';
  let wins = 0;
  let highTotal = 0;
  let lowTotal = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const teams = paired ? pairTeams(seed >> 1) : soloTeams(slots[(seed >> 1) % 4] ?? 1);
    const strongSide = seed % 2;
    const run = await runMinigameHeadless(module, {
      players: 4,
      seed,
      teams,
      bots: slots.map((slot) => ({
        slot,
        strength: teamOf(teams, slot) === strongSide ? high : low,
      })),
    });
    const result = run.outcome?.result;
    if (result?.outcome?.kind !== 'teams') throw new Error(`${id}: kein Ausgang (Seed ${seed})`);
    const { winner } = result.outcome;
    if (winner === null) wins += 0.5;
    else if (winner === strongSide) wins++;
    for (const { score, slot } of result.placements) {
      if (teamOf(teams, slot) === strongSide) highTotal += score;
      else lowTotal += score;
    }
  }
  return {
    id,
    lineup: 'seiten',
    high,
    low,
    seeds,
    highWins: wins / seeds,
    highScore: highTotal / seeds,
    lowScore: lowTotal / seeds,
  };
}

/**
 * Gewinnt die Einzelne, wenn alle vier Plätze gleich stark sind (CHAOS-265)? Siegquote im echten
 * Modul, Unentschieden halb; der Platz der Einzelnen wechselt je Seed.
 */
export async function soloWinRate(id: string, strength: number, seeds: number): Promise<number> {
  const module = getMinigameModule(id);
  if (!module) throw new Error(`Minispiel ${id} fehlt`);
  const slots: readonly Slot[] = [1, 2, 3, 4];
  let wins = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const teams = soloTeams(slots[seed % 4] ?? 1);
    const bots = slots.map((slot) => ({ slot, strength }));
    const run = await runMinigameHeadless(module, { players: 4, seed, teams, bots });
    const outcome = run.outcome?.result.outcome;
    if (outcome?.kind !== 'teams') throw new Error(`${id}: kein Ausgang (Seed ${seed})`);
    if (outcome.winner === null) wins += 0.5;
    else if (outcome.winner === 0) wins++;
  }
  return wins / seeds;
}

/**
 * Spielstil gegen neutral (CHAOS-186, EXP-044): zwei KI-Plätze mit `style` gegen zwei ohne Stil,
 * alle mit Stärke `strength`, Sitze wechseln je Seed. `highWins` ist hier die Siegquote der
 * Plätze **mit** Stil; 0,5 heißt: Der Stil ändert die Stärke nicht.
 */
export async function botStyleDuel(
  id: string,
  style: MinigameBotStyle,
  strength: number,
  seeds: number,
): Promise<BotStrengthDuel> {
  const module = getMinigameModule(id);
  if (!module) throw new Error(`Minispiel ${id} fehlt`);
  const slots: readonly Slot[] = [1, 2, 3, 4];
  let wins = 0;
  let styledTotal = 0;
  let plainTotal = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const styled = (slot: Slot) => (slot - 1 + seed) % 2 === 0;
    const run = await runMinigameHeadless(module, {
      players: 4,
      seed,
      bots: slots.map((slot) => (styled(slot) ? { slot, strength, style } : { slot, strength })),
    });
    const placements = run.outcome?.result.placements;
    if (!placements) throw new Error(`${id}: kein Ergebnis (Seed ${seed})`);
    const winners = placements.filter((entry) => entry.place === 1);
    for (const winner of winners) if (styled(winner.slot)) wins += 1 / winners.length;
    for (const entry of placements) {
      if (styled(entry.slot)) styledTotal += entry.score;
      else plainTotal += entry.score;
    }
  }
  return {
    id,
    lineup: 'duell',
    high: strength,
    low: strength,
    seeds,
    highWins: wins / seeds,
    highScore: styledTotal / seeds / 2,
    lowScore: plainTotal / seeds / 2,
  };
}
