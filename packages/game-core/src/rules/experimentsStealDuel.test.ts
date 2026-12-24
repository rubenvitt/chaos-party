/**
 * Münzklau-Duell (CHAOS-262, EXP-057). Smoke-Test immer; volle Tabellen nur mit
 *
 * ```sh
 * EXPERIMENTS=stealduel pnpm exec vitest run packages/game-core/src/rules/experimentsStealDuel.test.ts --silent=false
 * ```
 */
import { describe, expect, it } from 'vitest';
import { seedRange, toMarkdown } from './experiments.ts';
import {
  gameExperiment,
  LEAD_FACTORS,
  MATCHUPS,
  matchupExperiment,
  runStealDuelExperiment,
  simulateStealDuel,
} from './experimentsStealDuel.ts';

const runtime = globalThis as {
  process?: { env?: Record<string, string | undefined> };
  console?: { log: (...values: unknown[]) => void };
};

describe('Münzklau-Duell: Smoke-Test', () => {
  it('liefert vollständige Tabellen', () => {
    const matchups = matchupExperiment(20);
    expect(matchups.rows).toHaveLength(MATCHUPS.length);
    const games = gameExperiment({ seeds: seedRange(2), players: [4], rounds: 3 });
    expect(games.rows).toHaveLength(LEAD_FACTORS.length + 1);
    for (const table of [matchups, games]) {
      for (const row of table.rows) expect(row).toHaveLength(table.headers.length);
      expect(toMarkdown(table)).not.toContain('NaN');
    }
  });

  it('ohne Regel gibt es keine Duelle', () => {
    expect(simulateStealDuel(null, false, 1, 4, 5).duels).toEqual([]);
  });
});

describe.runIf(runtime.process?.env?.EXPERIMENTS === 'stealduel')(
  'Münzklau-Duell: volle Tabellen (EXPERIMENTS=stealduel)',
  () => {
    it('druckt die Tabellen als Markdown', { timeout: 600_000 }, () => {
      runtime.console?.log(runStealDuelExperiment());
    });
  },
);
