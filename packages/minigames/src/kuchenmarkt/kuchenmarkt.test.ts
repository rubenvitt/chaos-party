import { createMinigameRng, checkSecret, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { MARKT_MS, MARKT_RULES, MarktLogic, type PriceTags } from './logic.ts';

const STEP = 1 / 60;
const make = (slots: readonly Slot[] = [1, 2, 3, 4], seed = 3) =>
  new MarktLogic(slots, createMinigameRng(seed), MARKT_MS);

/** Läuft bis zum Beginn dieses Abschnitts. */
function until(logic: MarktLogic, phase: MarktLogic['phase']): void {
  do logic.step(STEP);
  while (logic.phase !== phase && !logic.finished);
}
const scores = (logic: MarktLogic) => logic.board.entries().map(({ score }) => score);

describe('Kuchenmarkt', () => {
  it('verkauft zuerst am billigsten Stand, dann am nächsten', () => {
    const logic = make([1, 2, 3]);
    until(logic, 'preis');
    logic.customers = 5;
    logic.choose(1, 'frech');
    logic.choose(2, 'spottbillig');
    logic.choose(3, 'stolz');
    until(logic, 'verkauf');
    expect(logic.queue).toEqual([2, 2, 2, 3, 3]);
    const { coins } = MARKT_RULES;
    expect(scores(logic)).toEqual([0, 3 * coins.spottbillig, 2 * coins.stolz]);
  });

  it('gleiche Preise wechseln sich ab, wer kein Schild hat, verkauft nichts', () => {
    const logic = make([1, 2, 3]);
    until(logic, 'preis');
    logic.customers = 3;
    const tags: PriceTags = new Map([
      [1, 'stolz'],
      [2, 'stolz'],
      [3, null],
    ]);
    expect(logic.sell(tags)).toEqual([1, 2, 1]);
  });

  it('es kommen immer Gäste, aber nie genug für alle Kuchen', () => {
    for (let seed = 1; seed < 30; seed++) {
      const logic = make([1, 2], seed);
      until(logic, 'preis');
      expect(logic.customers).toBeGreaterThan(1);
      expect(logic.customers).toBeLessThan(2 * MARKT_RULES.stock);
      const own = logic.secretOf(1);
      expect(own && checkSecret(own)).toEqual({ ok: true });
    }
  });
});
