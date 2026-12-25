import { createMinigameRng, checkSecret, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { LEITER_MS, LEITER_RULES, LeiterLogic } from './logic.ts';

const STEP = 1 / 60;
const make = (slots: readonly Slot[] = [1, 2, 3, 4], seed = 3) =>
  new LeiterLogic(slots, createMinigameRng(seed), LEITER_MS);

/** Läuft bis zum Beginn dieses Abschnitts. */
function until(logic: LeiterLogic, phase: LeiterLogic['phase']): void {
  do logic.step(STEP);
  while (logic.phase !== phase && !logic.finished);
}
const scores = (logic: LeiterLogic) => logic.board.entries().map(({ score }) => score);

/** Lässt ein Huhn so viele Rucke hochklettern (negativ = runter). */
function climb(logic: LeiterLogic, slot: Slot, steps: number): void {
  for (let n = 0; n < Math.abs(steps); n++) {
    logic.aim(slot, 0, Math.sign(steps));
    logic.aim(slot, 0, 0);
  }
}

describe('Hühnerleiter', () => {
  it('jeder Ruck ist eine Stange, ein gehaltener Stick zählt nur einmal', () => {
    const logic = make([1]);
    until(logic, 'klettern');
    logic.aim(1, 0, 1);
    logic.aim(1, 0, 1);
    expect(logic.secretOf(1)?.aim).toBe('1');
    logic.aim(1, 0, 0);
    climb(logic, 1, 2);
    expect(logic.secretOf(1)?.aim).toBe('3');
    climb(logic, 1, -1);
    expect(logic.secretOf(1)?.aim).toBe('2');
    climb(logic, 1, 9);
    expect(logic.secretOf(1)?.aim).toBe('4');
  });

  it('von unten fressen nur die, die allein und nicht auf der Henne sitzen', () => {
    const logic = make();
    until(logic, 'klettern');
    logic.hen = '2';
    climb(logic, 1, 1);
    climb(logic, 2, 1);
    climb(logic, 3, 4);
    climb(logic, 4, 3);
    until(logic, 'fressen');
    expect(logic.fed).toEqual([4, 3]);
    expect(scores(logic)).toEqual([
      LEITER_RULES.crowd,
      LEITER_RULES.crowd,
      LEITER_RULES.corn[1],
      LEITER_RULES.corn[0],
    ]);
    until(logic, 'klettern');
    logic.hen = '1';
    climb(logic, 1, 1);
    until(logic, 'fressen');
    expect(logic.fed).toEqual([]);
  });

  it('antippen legt sofort fest, danach bewegt der Stick nichts mehr', () => {
    const logic = make([1, 2]);
    until(logic, 'klettern');
    logic.hen = '4';
    logic.choose(1, '3');
    climb(logic, 1, 1);
    until(logic, 'fressen');
    expect(logic.shown.get(1)).toBe('3');
    const own = logic.secretOf(1);
    expect(own && checkSecret(own)).toEqual({ ok: true });
  });

  it('jede Runde beginnt wieder unten auf dem Boden', () => {
    const logic = make([1, 2]);
    until(logic, 'klettern');
    climb(logic, 1, 2);
    until(logic, 'fressen');
    until(logic, 'klettern');
    expect(logic.hasChosen(1)).toBe(false);
  });
});
