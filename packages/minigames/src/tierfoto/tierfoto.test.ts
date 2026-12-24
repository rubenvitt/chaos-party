import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { FOTO_RULES as R, FotoLogic, centredAt, positionAt, type Animal } from './logic.ts';

const STEP = 1 / 60;
const LAG = 0.05;
const runner = (id: number, owner: 0 | 1, x: number, v: number): Animal => {
  return { id, owner, legs: [{ at: 0, x, v }], goneAt: 30, shot: false };
};
/** Uferweg mit genau diesen Tieren. */
function game(...animals: Animal[]) {
  const logic = new FotoLogic([1], createMinigameRng(1), 40_000);
  logic.animals = animals;
  for (const who of logic.photographers) who.nextAt = 99;
  return logic;
}
function until(logic: FotoLogic, at: number) {
  while (logic.clock.time < at) logic.step(STEP);
}

describe('Tierfoto', () => {
  it('Mitte zählt am meisten, am Rand fast nichts', () => {
    const centre = game(runner(1, 1, -8, 4));
    until(centre, 2 + LAG);
    expect(centre.shoot(1)).toMatchObject({ type: 'photo', points: R.best, bombed: false });
    const edge = game(runner(1, 1, -8, 4));
    until(edge, 2.3 + LAG);
    const photo = edge.shoot(1);
    expect(photo?.type === 'photo' && photo.points).toBeLessThan(5);
  });

  it('ein Tier direkt daneben verdirbt das Bild', () => {
    const logic = game(runner(1, 1, -8, 4), runner(2, 0, 8, -4));
    until(logic, 2 + LAG);
    expect(logic.shoot(1)).toMatchObject({ points: R.bombed, bombed: true });
  });

  it('ohne eigenes Tier im Rahmen ist es nur Gras, und der Film ist endlich', () => {
    const logic = game(runner(1, 0, 0, 0));
    for (let n = 0; n < R.film; n++) {
      until(logic, logic.clock.time + R.shutterS + 0.02);
      expect(logic.shoot(1)).toEqual({ type: 'empty', slot: 1 });
    }
    until(logic, logic.clock.time + 1);
    expect(logic.shoot(1)).toBeNull();
  });

  it('kennt jeden Durchgang durch die Mitte, auch nach dem Umkehren', () => {
    const legs = [
      { at: 0, x: -8, v: 4 },
      { at: 2.5, x: 2, v: -4 },
    ];
    const animal: Animal = { id: 1, owner: 1, legs, goneAt: 6, shot: false };
    expect(centredAt(animal)).toEqual([2, 3]);
    expect(positionAt(animal, 2.75)).toBeCloseTo(1);
  });
});
