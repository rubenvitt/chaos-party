import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { PFEIL_RULES as R, PfeilLogic, WAYS } from './logic.ts';

const STEP = 1 / 60;
const make = (seed = 9) => new PfeilLogic([1, 2], createMinigameRng(seed), 50_000);

function next(logic: PfeilLogic, phase: string): void {
  do logic.step(STEP);
  while (logic.phase !== phase && !logic.finished);
}
function go(logic: PfeilLogic, slot: 1 | 2, side: number): void {
  const way = WAYS[side] ?? WAYS[0];
  logic.point(slot, way.x, way.z);
}

describe('Pfeilwirrwarr', () => {
  it('der Pfeil zeigt auf die trockene Seite, der rote auf die gegenüber', () => {
    const logic = make();
    let reds = 0;
    for (let wave = 0; wave < R.waves; wave++) {
      next(logic, 'pfeil');
      if (logic.red) reds++;
      expect(logic.safe).toBe(logic.red ? (logic.arrow + 2) % 4 : logic.arrow);
      expect(logic.red && wave < R.redFrom).toBe(false);
      expect(logic.decoys.length > 0 && wave < R.noiseFrom).toBe(false);
      next(logic, 'pause');
    }
    expect(reds).toBeGreaterThan(3);
  });

  it('bis zur Welle darf man sich umentscheiden, wer in der Mitte bleibt, wird nass', () => {
    const logic = make();
    next(logic, 'pfeil');
    go(logic, 1, (logic.safe + 1) % 4);
    go(logic, 1, logic.safe);
    next(logic, 'pause');
    expect(logic.sailor(1)?.dry).toBe(true);
    expect(logic.sailor(2)?.dry).toBe(false);
    expect(logic.board.get(1)).toBe(1);
    expect(logic.board.get(2)).toBe(0);
  });

  it('eine Serie zählt mehr, die letzten Wellen doppelt', () => {
    const logic = make();
    let expected = 0;
    for (let wave = 0; wave < R.waves; wave++) {
      next(logic, 'pfeil');
      go(logic, 1, logic.safe);
      next(logic, 'pause');
      expected += (wave + 1 >= R.streak ? 2 : 1) * (wave >= R.doubleFrom ? 2 : 1);
      expect(logic.board.get(1)).toBe(expected);
    }
  });

  it('das Fenster wird immer kürzer, bleibt aber lang genug zum Reagieren', () => {
    const logic = make();
    const windows = Array.from({ length: R.waves }, (_, wave) => logic.windowS(wave));
    expect(windows).toEqual([...windows].sort((a, b) => b - a));
    expect(windows.at(-1)).toBeGreaterThanOrEqual(1);
  });
});
