import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { NUSS_RULES as R, NussLogic, type Bowl } from './logic.ts';

const STEP = 1 / 60;
const make = () => new NussLogic([1, 2, 3], createMinigameRng(3), 45_000);
function bowl(logic: NussLogic): Bowl {
  const found = logic.bowl(1);
  if (!found) throw new Error('keine Schale');
  return found;
}
function wait(logic: NussLogic, seconds: number): void {
  for (let n = 0; n < seconds * 60; n++) logic.step(STEP);
}
/** Knackt in fester Reihenfolge (`true` = Stein). */
function crack(logic: NussLogic, order: readonly boolean[]) {
  bowl(logic).rest = [false, false, ...order.toReversed()];
  return order.map(() => {
    const event = logic.crack(1);
    wait(logic, R.crackS + 0.02);
    return event;
  });
}

describe('Nussknacker', () => {
  it('das Etikett stimmt', () => {
    const { bowls } = make();
    for (const { stones, rest } of bowls) {
      expect(rest).toHaveLength(R.bowl);
      expect(rest.filter(Boolean)).toHaveLength(stones);
      expect(stones).toBeGreaterThanOrEqual(R.stones[0]);
    }
  });

  it('die dritte Nuss ist drei wert, gesichert zählt es', () => {
    const logic = make();
    crack(logic, [false, false, false]);
    expect(logic.bank.pot(1)).toBe(1 + 2 + 3);
    expect(logic.board.get(1)).toBe(0);
    logic.secure(1);
    expect(logic.board.get(1)).toBe(6);
    expect(bowl(logic).nuts).toBe(0);
  });

  it('der erste Stein warnt nur, der zweite kostet den Topf', () => {
    const logic = make();
    // Nur wer mitspielt, bekommt etwas geschenkt.
    logic.crack(3);
    const [, , stone, , ouch] = crack(logic, [false, false, true, false, true]);
    expect(stone?.type).toBe('stone');
    if (ouch?.type !== 'ouch') throw new Error('kein zweiter Stein');
    expect(ouch.lost).toBe(6);
    expect(ouch.gift).toEqual({ to: 3, nuts: 3 });
    expect(logic.board.get(3)).toBe(3);
    expect(logic.crack(1)).toBeNull();
    wait(logic, R.painS);
    expect(bowl(logic).loose).toBe(false);
  });
});
