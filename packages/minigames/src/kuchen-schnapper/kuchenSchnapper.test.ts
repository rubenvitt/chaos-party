import { createMinigameRng, checkSecret, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { SCHNAPPER_MS, SCHNAPPER_RULES, SchnapperLogic } from './logic.ts';

const STEP = 1 / 60;
const make = (slots: readonly Slot[] = [1, 2, 3, 4], seed = 3) =>
  new SchnapperLogic(slots, createMinigameRng(seed), SCHNAPPER_MS);

/** Läuft bis zum Beginn dieses Abschnitts. */
function until(logic: SchnapperLogic, phase: SchnapperLogic['phase']): void {
  do logic.step(STEP);
  while (logic.phase !== phase && !logic.finished);
}
const scores = (logic: SchnapperLogic) => logic.board.entries().map(({ score }) => score);

describe('Kuchen-Schnapper', () => {
  /** Eine Runde: Diese Plätze schnappen, alle anderen teilen. */
  function round(logic: SchnapperLogic, greedy: readonly Slot[]): void {
    until(logic, 'waehlen');
    logic.pieces = 8;
    for (const slot of logic.slots) logic.press(slot, greedy.includes(slot) ? 'b' : 'a');
    until(logic, 'zeigen');
  }

  it('teilen alle, bekommt jeder gleich viel', () => {
    const logic = make();
    round(logic, []);
    expect(scores(logic)).toEqual([2, 2, 2, 2]);
  });

  it('schnappt einer, hat er alles; schnappen zwei, sammeln die Braven Krümel', () => {
    const lone = make();
    round(lone, [2]);
    expect(scores(lone)).toEqual([0, 8, 0, 0]);
    const both = make();
    round(both, [2, 3]);
    const { crumbs } = SCHNAPPER_RULES;
    expect(scores(both)).toEqual([crumbs, 0, 0, crumbs]);
    expect(both.result).toBe('gefallen');
  });

  it('mit Sahne an den Fingern rutscht immer mehr zu den Braven, Teilen macht sauber', () => {
    const logic = make();
    round(logic, [1]);
    round(logic, [1]);
    expect(scores(logic)).toEqual([8 + 4, 1, 1, 1]);
    expect(logic.cream(1)).toBe(2);
    round(logic, []);
    round(logic, []);
    expect(logic.cream(1)).toBe(0);
  });

  it('wer nichts drückt, bekommt nichts', () => {
    const logic = make([1, 2]);
    until(logic, 'waehlen');
    logic.press(1, 'a');
    const own = logic.secretOf(1);
    expect(own && checkSecret(own)).toEqual({ ok: true });
    until(logic, 'zeigen');
    expect(logic.board.get(1)).toBeGreaterThan(0);
    expect(logic.board.get(2)).toBe(0);
  });
});
