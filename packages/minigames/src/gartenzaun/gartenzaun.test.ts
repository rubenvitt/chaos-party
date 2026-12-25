import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { ZAUN_RULES as R, ZaunLogic } from './logic.ts';

const STEP = 1 / 60;
const make = (slots: readonly Slot[] = [1, 2]) =>
  new ZaunLogic(slots, createMinigameRng(3), 45_000);

/** Steckt nacheinander Pfosten an diesen Ecken, liefert das letzte Ereignis. */
function fence(logic: ZaunLogic, slot: Slot, corners: readonly (readonly [number, number])[]) {
  const fencer = logic.fencer(slot);
  if (!fencer) throw new Error('fehlt');
  return corners.map(([x, z]) => {
    Object.assign(fencer, { x, z });
    return logic.plant(slot);
  });
}
const SQUARE = [
  [0, 0],
  [3, 0],
  [3, 3],
  [0, 3],
  [0, 0],
] as const;

describe('Gartenzaun', () => {
  it('erst der geschlossene Zaun bringt Felder', () => {
    const logic = make();
    expect(fence(logic, 1, SQUARE.slice(0, 4)).at(-1)).toMatchObject({
      type: 'post',
      fresh: false,
    });
    expect(logic.board.entries()[0]?.score).toBe(0);
    expect(logic.plant(1)).toBeNull();
    expect(fence(logic, 1, [[0, 0]])[0]).toMatchObject({ type: 'closed', cells: 9, stolen: 0 });
    expect(logic.board.entries()[0]?.score).toBe(9);
    expect(logic.fencer(1)?.posts).toEqual([]);
  });

  it('ein Zaun um fremde Felder nimmt sie weg', () => {
    const logic = make();
    fence(logic, 1, SQUARE);
    const shifted = SQUARE.map(([x, z]) => [x + 1, z] as const);
    expect(fence(logic, 2, shifted).at(-1)).toMatchObject({ type: 'closed', cells: 9, stolen: 6 });
    expect(logic.board.entries().map(({ score }) => score)).toEqual([3, 9]);
  });

  it('zu weit weg oder keine Pfosten mehr: Es beginnt ein neuer Zaun', () => {
    const logic = make();
    expect(
      fence(logic, 1, [
        [-4, 0],
        [0, 0],
      ])[1],
    ).toMatchObject({ type: 'post', fresh: true });
    const line = Array.from({ length: R.maxPosts + 1 }, (_, n) => [n - 3, 2] as const);
    const events = fence(logic, 2, line);
    expect(events.at(-1)).toMatchObject({ fresh: true });
    expect(logic.fencer(2)?.posts).toHaveLength(1);
  });

  it('die Ziege frisst offene Zäune und flieht vor Figuren', () => {
    const logic = make([1]);
    fence(logic, 1, [
      [1, 0],
      [3, 0],
    ]);
    Object.assign(logic.fencer(1) ?? {}, { x: -6, z: 4 });
    const seen: string[] = [];
    for (let t = 0; t < 12; t += STEP) for (const { type } of logic.step(STEP)) seen.push(type);
    expect(seen).toContain('eaten');
    expect(logic.fencer(1)?.posts).toEqual([]);
    const { goat } = logic;
    Object.assign(logic.fencer(1) ?? {}, { x: goat.x + 0.8, z: goat.z });
    const before = goat.x;
    expect(logic.step(STEP).map(({ type }) => type)).toEqual(['scared']);
    for (let t = 0; t < 0.5; t += STEP) logic.step(STEP);
    expect(goat.x).toBeLessThan(before - 1);
  });
});
