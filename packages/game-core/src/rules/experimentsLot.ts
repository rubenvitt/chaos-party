/**
 * Brett-Experiment EXP-047 (CHAOS-217, `docs/experiments.md`): Losbude als eigenes Feld auf dem
 * Rummelplatz. Vergleicht das Brett ohne Lose mit Losfeldern an verschiedenen Stellen und mit
 * einer Karussell-Ausfahrt, die vor die Losbudengasse statt dahinter führt.
 *
 * ```sh
 * EXPERIMENTS=lose pnpm exec vitest run packages/game-core/src/rules/experimentsLot.test.ts --silent=false
 * ```
 *
 * Näherungen aus Bot-Partien, kein Spaß-Beweis.
 */
import { RUMMELPLATZ } from '../board/rummelplatz.ts';
import type { BoardDefinition, SpaceKind } from '../types.ts';
import { mean, num, pct, runVariant, seedRange, seedText, withSpaceKinds } from './experiments.ts';
import type { ExperimentSetup, Table } from './experiments.ts';
import { boardVariant } from './experimentsBoard.ts';

export const LOT_SETUP: ExperimentSetup = { seeds: seedRange(300), players: [2, 4], rounds: 12 };

/** Feldtypen vor CHAOS-217 (keine Losfelder). */
const KINDS_BEFORE: Readonly<Record<string, SpaceKind>> = {
  s03: 'item',
  s36: 'item',
  s45: 'coins-plus',
  s48: 'coins-plus',
  s51: 'coins-plus',
  s64: 'item',
};
const ALLEY: Readonly<Record<string, SpaceKind>> = { s45: 'lot', s48: 'lot', s51: 'lot' };

function lots(id: string, kinds: Readonly<Record<string, SpaceKind>>): BoardDefinition {
  return withSpaceKinds(RUMMELPLATZ, { ...KINDS_BEFORE, ...kinds }, id);
}

/** Karussell-Ausfahrt West führt auf die Gabel C (s39) statt mitten ins Spiegelkabinett. */
function westToFork(board: BoardDefinition): BoardDefinition {
  return {
    ...board,
    id: `${board.id}-west`,
    spaces: board.spaces.map((s) => (s.id === 's72' ? { ...s, next: ['s39'] } : s)),
  };
}

export const LOT_BOARDS: readonly { readonly label: string; readonly board: BoardDefinition }[] = [
  { label: 'A ohne Lose (bisher)', board: lots('lose-a', {}) },
  { label: 'B Lose nur in der Gasse', board: lots('lose-b', ALLEY) },
  { label: 'C Gasse + s64', board: lots('lose-c', { ...ALLEY, s64: 'lot' }) },
  { label: 'D Gasse + s36 + s64', board: lots('lose-d', { ...ALLEY, s36: 'lot', s64: 'lot' }) },
  { label: 'E Gasse + s03 + s64', board: lots('lose-e', { ...ALLEY, s03: 'lot', s64: 'lot' }) },
  { label: 'F wie C, West → Gabel C', board: westToFork(lots('lose-c', { ...ALLEY, s64: 'lot' })) },
];

/** Zeile je Brett und Spielerzahl: Lose, Wegwahl, Trophäen, Münzen und Vorteil der Gasse. */
export function lotExperiment(setup: ExperimentSetup = LOT_SETUP): Table {
  const rows: string[][] = [];
  for (const { label, board } of LOT_BOARDS) {
    for (const players of setup.players) {
      const results = runVariant(boardVariant('L', label, board), players, setup);
      const games = Math.max(1, results.length);
      const lotsOf = (r: (typeof results)[number]) =>
        Object.values(r.lotsDrawn).reduce((a, b) => a + b, 0);
      const chosen = (id: string) =>
        results.reduce((n, r) => n + (r.pathsChosen[id] ?? 0), 0) / games;
      let alley = 0;
      let alleyWins = 0;
      for (const r of results) {
        const winners = r.ranking.filter((e) => e.place === 1);
        const visitors = new Set(
          r.pathChoices.filter((c) => c.spaceId === 's44').map((c) => c.slot),
        );
        alley += visitors.size;
        alleyWins += winners.filter((w) => visitors.has(w.slot)).length / winners.length;
      }
      rows.push([
        label,
        String(players),
        num(mean(results.map(lotsOf)), 2),
        pct(results.filter((r) => lotsOf(r) > 0).length / games),
        `${num(chosen('s44'), 2)} / ${num(chosen('s54'), 2)}`,
        num(mean(results.map((r) => r.trophiesBought)), 2),
        num(mean(results.map((r) => r.trophyGap ?? 0)), 2),
        num(mean(results.flatMap((r) => r.finalPlayers.map((p) => p.stats.coinsEarned)))),
        `${pct(alley === 0 ? 0 : alleyWins / alley)} (fair ${pct(1 / players)})`,
      ]);
    }
  }
  return {
    title: `EXP-047 Losbude (Rummelplatz, ${String(setup.rounds)} Runden, ${seedText(setup)})`,
    headers: [
      'Brett',
      'Sp.',
      'Lose je Partie',
      'Partien mit Los',
      'Gasse / Spiegel gewählt',
      'Trophäen',
      'Abstand 1/2',
      'Münzen je Person',
      'Sieg mit Gasse',
    ],
    rows,
  };
}
