import { createMinigameRng, checkSecret, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { FLOSS_MS, FLOSS_RULES, FlossLogic } from './logic.ts';

const STEP = 1 / 60;
const make = (slots: readonly Slot[] = [1, 2, 3, 4], seed = 3) =>
  new FlossLogic(slots, createMinigameRng(seed), FLOSS_MS);

/** Läuft bis zum Beginn dieses Abschnitts. */
function until(logic: FlossLogic, phase: FlossLogic['phase']): void {
  do logic.step(STEP);
  while (logic.phase !== phase && !logic.finished);
}
const scores = (logic: FlossLogic) => logic.board.entries().map(({ score }) => score);

/** Eine Ladung: Diese Plätze nehmen Steine, alle anderen Federn. */
function load(logic: FlossLogic, stones: readonly Slot[], wave: Slot): void {
  until(logic, 'laden');
  logic.wave = wave;
  for (const slot of logic.slots) logic.press(slot, stones.includes(slot) ? 'a' : 'b');
  until(logic, 'kippen');
}

describe('Floß-Fracht', () => {
  const { stein, feder } = FLOSS_RULES.worth;

  it('im Hafen zählt, was noch an Bord ist', () => {
    const logic = make();
    load(logic, [1, 2], 4);
    expect(scores(logic)).toEqual([0, 0, 0, 0]);
    load(logic, [1], 4);
    expect(logic.wet).toEqual([]);
    expect(scores(logic)).toEqual([2 * stein, stein + feder, 2 * feder, 2 * feder]);
    until(logic, 'laden');
    expect(logic.aboard()).toBe(0);
  });

  it('trägt das Floß zu viel, verliert die schwerste Ecke alles', () => {
    const logic = make();
    load(logic, [1, 2, 3], 4);
    load(logic, [1, 2], 4);
    expect(logic.wet).toEqual([1, 2]);
    expect(scores(logic)).toEqual([0, 0, stein + feder, 2 * feder]);
  });

  it('die Welle macht ihre Ecke um einen Stein schwerer', () => {
    const logic = make();
    load(logic, [1, 2, 3, 4], 1);
    expect(logic.wet).toEqual([]);
    load(logic, [1, 2], 1);
    expect(logic.wet).toEqual([1]);
  });

  it('verteilt zwei, drei und vier Leute gleichmäßig ringsum', () => {
    for (const slots of [
      [1, 2],
      [1, 2, 3],
      [1, 2, 3, 4],
    ] as const) {
      const logic = make(slots);
      const sum = slots.reduce((n, slot) => n + logic.corner(slot).x + logic.corner(slot).z, 0);
      expect(sum).toBeCloseTo(0);
      expect(logic.capacity).toBe(slots.length);
      until(logic, 'laden');
      const own = logic.secretOf(1);
      expect(own && checkSecret(own)).toEqual({ ok: true });
    }
  });
});
