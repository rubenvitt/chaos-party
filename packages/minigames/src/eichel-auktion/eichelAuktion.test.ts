import { createMinigameRng, checkSecret, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { AUKTION_MS, AUKTION_RULES, AuktionLogic } from './logic.ts';

const STEP = 1 / 60;
const make = (slots: readonly Slot[] = [1, 2, 3, 4], seed = 3) =>
  new AuktionLogic(slots, createMinigameRng(seed), AUKTION_MS);

/** Läuft bis zum Beginn dieses Abschnitts. */
function until(logic: AuktionLogic, phase: AuktionLogic['phase']): void {
  do logic.step(STEP);
  while (logic.phase !== phase && !logic.finished);
}
const scores = (logic: AuktionLogic) => logic.board.entries().map(({ score }) => score);

describe('Eichel-Auktion', () => {
  it('alle zahlen, nur das höchste Gebot bekommt den Haufen', () => {
    const logic = make([1, 2, 3]);
    until(logic, 'bieten');
    const { prize } = logic;
    logic.choose(1, 'viel');
    logic.choose(2, 'wenig');
    until(logic, 'zeigen');
    expect(scores(logic)).toEqual([prize, 0, 0]);
    const { purse, cost } = AUKTION_RULES;
    expect([1, 2, 3].map((slot) => logic.purse(slot as Slot))).toEqual([
      purse - cost.viel,
      purse - cost.wenig,
      purse,
    ]);
  });

  it('bei Gleichstand oben bekommt niemand etwas, der Haufen wächst', () => {
    const logic = make([1, 2, 3]);
    until(logic, 'bieten');
    const { prize } = logic;
    logic.choose(1, 'viel');
    logic.choose(2, 'viel');
    logic.choose(3, 'wenig');
    until(logic, 'zeigen');
    expect(scores(logic)).toEqual([0, 0, 0]);
    until(logic, 'bieten');
    expect(logic.prize).toBeGreaterThan(prize);
  });

  it('ein leerer Vorrat kann nur noch passen, ein kleiner bietet seinen Rest', () => {
    const logic = make([1, 2]);
    for (const bid of ['alles', 'alles', 'alles', 'viel', 'wenig'] as const) {
      until(logic, 'bieten');
      logic.choose(1, bid);
      until(logic, 'zeigen');
    }
    until(logic, 'bieten');
    expect(logic.purse(1)).toBe(2);
    expect(logic.menu(1).at(-1)?.label).toBe('2 Eicheln');
    logic.choose(1, 'viel');
    until(logic, 'zeigen');
    until(logic, 'bieten');
    expect(logic.menu(1).map(({ id }) => id)).toEqual(['nichts']);
    const own = logic.secretOf(2);
    expect(own && checkSecret(own)).toEqual({ ok: true });
  });

  it('der größte Haufen kommt immer zum Schluss', () => {
    const logic = make([1, 2]);
    while (logic.round < logic.script.rounds - 1) {
      until(logic, 'bieten');
      logic.choose(1, 'wenig');
      until(logic, 'zeigen');
    }
    expect(Math.max(...AUKTION_RULES.prizes)).toBe(logic.gains.get(1));
  });
});
