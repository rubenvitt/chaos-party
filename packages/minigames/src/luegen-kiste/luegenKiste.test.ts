import { createMinigameRng, checkSecret, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { KISTE_MS, KISTE_RULES, KisteLogic, claimPoints } from './logic.ts';

const STEP = 1 / 60;
const make = (slots: readonly Slot[] = [1, 2, 3, 4], seed = 3) =>
  new KisteLogic(slots, createMinigameRng(seed), KISTE_MS);

/** Läuft bis zum Beginn dieses Abschnitts. */
function until(logic: KisteLogic, phase: KisteLogic['phase']): void {
  do logic.step(STEP);
  while (logic.phase !== phase && !logic.finished);
}

describe('Lügen-Kiste', () => {
  it('belohnt geglaubtes Gold, bestraft erwischte Lügen', () => {
    const { believed, honest, caught } = KISTE_RULES;
    expect(claimPoints('gold', 'plunder', false)).toBe(believed);
    expect(claimPoints('gold', 'plunder', true)).toBe(caught);
    expect(claimPoints('gold', 'gold', true)).toBe(honest);
    expect(claimPoints('plunder', 'plunder', true)).toBe(honest);
    expect(claimPoints(null, 'gold', false)).toBe(0);
  });

  it('jede Kiste hat genau einen Richter, nie den Besitzer, und der wechselt', () => {
    const logic = make();
    const seen = new Set<Slot>();
    for (let round = 0; round < 3; round++) {
      until(logic, 'behaupten');
      const suspects = logic.slots.map((slot) => logic.suspect(slot));
      expect(new Set(suspects).size).toBe(4);
      for (const slot of logic.slots) {
        expect(logic.suspect(slot)).not.toBe(slot);
        expect(logic.suspect(logic.judge(slot))).toBe(slot);
      }
      seen.add(logic.suspect(1));
      until(logic, 'zeigen');
    }
    expect(seen.size).toBe(3);
  });

  it('wer richtig zweifelt, bekommt Punkte, dem Lügner wächst die Nase', () => {
    // Sucht eine Runde, in der bei Platz 1 Plunder liegt.
    const seed = [1, 2, 3, 4, 5, 6, 7, 8].find((n) => {
      const logic = make([1, 2], n);
      until(logic, 'behaupten');
      return logic.contentOf(1) === 'plunder';
    });
    const logic = make([1, 2], seed);
    until(logic, 'behaupten');
    logic.press(1, 'a');
    logic.press(2, 'b');
    until(logic, 'urteilen');
    expect(logic.opened.size).toBe(0);
    expect(logic.secretOf(2)?.prompt).toBe('Da soll Gold drin sein.');
    logic.press(2, 'b');
    until(logic, 'zeigen');
    expect(logic.nose(1)).toBe(1);
    expect(logic.board.get(1)).toBe(0);
    expect(logic.gains.get(2)).toBe(KISTE_RULES.honest + KISTE_RULES.judge);
  });

  it('zeigt nur dem eigenen Handy, was drin ist', () => {
    const logic = make([1, 2]);
    until(logic, 'behaupten');
    const word = logic.contentOf(1) === 'gold' ? 'Gold' : 'Plunder';
    expect(logic.secretOf(1)?.prompt).toBe(`Bei dir liegt ${word}.`);
    const own = logic.secretOf(1);
    expect(own && checkSecret(own)).toEqual({ ok: true });
  });
});
