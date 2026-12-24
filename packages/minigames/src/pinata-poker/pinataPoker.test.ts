import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { PINATA_RULES as R, PinataLogic } from './logic.ts';

const STEP = 1 / 60;
const make = (seed = 3) => new PinataLogic([1, 2, 3], createMinigameRng(seed), 48_000);
/** Bis die Piñata in Reichweite des nächsten Spielers ist. */
function toReach(logic: PinataLogic) {
  while (!logic.inReach || logic.target === null) logic.step(STEP);
  return logic.target;
}
function next(logic: PinataLogic): void {
  const { beatAt } = logic;
  while (logic.beatAt === beatAt) logic.step(STEP);
}

describe('Piñata-Poker', () => {
  it('nur wer dran ist, trifft, und nur einmal je Schwung', () => {
    const logic = make();
    const turn = toReach(logic);
    const other = logic.kids.find(({ slot }) => slot !== turn)?.slot ?? 1;
    expect(logic.hit(other, true)?.type).toBe('miss');
    expect(logic.hit(turn, true)?.type).toBe('hit');
    expect(logic.hit(turn, true)?.type).not.toBe('hit');
    expect(logic.pinata.damage).toBe(R.hard.damage);
  });

  it('in jeder Runde kommt jeder einmal dran, nie zweimal hintereinander', () => {
    const logic = make();
    const order: number[] = [];
    for (let n = 0; n < 15; n++) {
      order.push(toReach(logic));
      next(logic);
    }
    for (let n = 0; n < 15; n += 3) expect(new Set(order.slice(n, n + 3)).size).toBe(3);
    for (const [n, slot] of order.entries()) if (n > 0) expect(slot).not.toBe(order[n - 1]);
  });

  it('wer sie platzen lässt, bekommt Bonbons oder Bienen', () => {
    for (const content of ['bonbons', 'bienen'] as const) {
      const logic = make();
      logic.pinata = { id: 9, content, strength: 1, damage: 0, hints: [] };
      const turn = toReach(logic);
      logic.board.set(turn, 30);
      expect(logic.hit(turn, false)?.type).toBe('burst');
      const prize = content === 'bonbons' ? R.candy : -R.sting;
      expect(logic.board.get(turn)).toBe(30 + R.soft.points + prize);
      expect(logic.target).toBeNull();
    }
  });

  it('die meisten Hinweise stimmen, aber nicht alle', () => {
    let [right, all] = [0, 0];
    for (let seed = 1; seed <= 60; seed++) {
      const logic = make(seed);
      logic.pinata = { id: 9, content: 'bienen', strength: 99, damage: 0, hints: [] };
      for (let n = 0; n < 5; n++) {
        logic.hit(toReach(logic), false);
        next(logic);
      }
      right += logic.pinata.hints.filter((hint) => hint === 'bienen').length;
      all += logic.pinata.hints.length;
    }
    expect(right / all).toBeGreaterThan(R.honest - 0.07);
    expect(right).toBeLessThan(all);
  });
});
