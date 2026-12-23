/** EXP-047 (CHAOS-217): Smoke-Test immer, volle Tabelle nur mit `EXPERIMENTS=lose`. */
import { describe, expect, it } from 'vitest';
import { seedRange, toMarkdown } from './experiments.ts';
import { LOT_BOARDS, lotExperiment } from './experimentsLot.ts';

const runtime = globalThis as {
  process?: { env?: Record<string, string | undefined> };
  console?: { log: (...values: unknown[]) => void };
};

describe('EXP-047: Losbude', () => {
  it('Tabelle entsteht; ohne Losfelder werden keine Lose gezogen, mit Losfeldern schon', () => {
    const table = lotExperiment({ seeds: seedRange(6), players: [4], rounds: 12 });
    expect(table.rows).toHaveLength(LOT_BOARDS.length);
    expect(table.rows[0]?.[2]).toMatch(/^0[.,]00$/);
    expect(table.rows[2]?.[2]).not.toMatch(/^0[.,]00$/);
  });
});

describe.runIf(runtime.process?.env?.EXPERIMENTS === 'lose')('EXP-047: volle Tabelle', () => {
  it('druckt die Tabelle', () => {
    runtime.console?.log(toMarkdown(lotExperiment()));
  }, 3_600_000);
});
