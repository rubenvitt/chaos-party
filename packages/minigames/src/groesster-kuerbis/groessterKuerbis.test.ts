import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { KUERBIS_RULES as R, KuerbisLogic } from './logic.ts';

const STEP = 1 / 60;

function until(logic: KuerbisLogic, phase: string): void {
  while (logic.rounds.phase === phase && !logic.finished) logic.step(STEP);
  while (logic.rounds.phase !== phase && !logic.finished) logic.step(STEP);
}
function goTo(logic: KuerbisLogic, slot: 1 | 2, rank: number): void {
  const pumpkin = logic.pumpkins.find((one) => one.rank === rank);
  const farmer = logic.farmer(slot);
  if (!pumpkin || !farmer) return;
  Object.assign(farmer, {
    x: pumpkin.x + (slot === 1 ? -1 : 1) * (pumpkin.size / 2 + 0.6),
    z: pumpkin.z,
  });
}
const make = (seed = 6) => new KuerbisLogic([1, 2], createMinigameRng(seed), 52_000);

describe('Größter Kürbis', () => {
  it('fünf verschieden große Kürbisse, die sich nicht berühren', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const logic = make(seed);
      for (let round = 0; round < R.rounds; round++) {
        until(logic, 'zeigen');
        const sorted = [...logic.pumpkins].sort((a, b) => b.size - a.size);
        expect(sorted.map(({ rank }) => rank)).toEqual([0, 1, 2, 3, 4]);
        for (const one of sorted) {
          for (const other of sorted) {
            if (one === other) continue;
            const gap = Math.hypot(one.x - other.x, one.z - other.z);
            expect(gap).toBeGreaterThan((one.size + other.size) / 2);
          }
        }
      }
    }
  });

  it('der größte bringt am meisten, der kleinste nichts', () => {
    const logic = make();
    until(logic, 'fragen');
    goTo(logic, 1, 0);
    goTo(logic, 2, R.count - 1);
    until(logic, 'loesen');
    expect(logic.board.get(1)).toBe(R.prizes[0]);
    expect(logic.board.get(2)).toBe(0);
  });

  it('stehen zwei beim selben Kürbis, teilen sie den Preis', () => {
    const logic = make();
    until(logic, 'fragen');
    goTo(logic, 1, 0);
    goTo(logic, 2, 0);
    until(logic, 'loesen');
    expect(logic.board.get(1)).toBe(R.prizes[0] / 2);
    expect(logic.board.get(2)).toBe(R.prizes[0] / 2);
  });
});
