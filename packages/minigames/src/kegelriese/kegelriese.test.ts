import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { PIN_RULES as R, PinLogic } from './logic.ts';

const STEP = 1 / 60;
const make = () => new PinLogic([1, 2, 3, 4], createMinigameRng(3), 45_000, 1);
function run(logic: PinLogic, seconds: number) {
  return Array.from({ length: Math.round(seconds * 60) }, () => logic.step(STEP)).flat();
}
/** Kegel an feste Plätze (x), Kronen aus dem Weg. */
function stage(logic: PinLogic, spots: readonly (readonly [number, number])[]): void {
  for (const crown of logic.crowns) crown.readyAt = 99;
  logic.pins.forEach((pin, i) => Object.assign(pin, { x: spots[i]?.[0], z: spots[i]?.[1] }));
}
function bowl(logic: PinLogic) {
  run(logic, 0.7);
  logic.press(1);
  run(logic, R.windS);
  logic.release(1);
  return run(logic, 1.2);
}

describe('Kegelriese', () => {
  it('ein Treffer reißt den Kegel dahinter mit um', () => {
    const logic = make();
    stage(logic, [
      [0, 2],
      [0, 3.3],
      [2.8, 1],
    ]);
    const fell = bowl(logic).flatMap((event) => (event.type === 'fell' ? [event.chain] : []));
    expect(fell).toEqual([false, true]);
    expect(logic.sides).toEqual([2 * R.points[2], 0]);
  });

  it('wer allein am Rand steht, bleibt stehen', () => {
    const logic = make();
    stage(logic, [
      [-2.9, 1],
      [2.9, 1],
      [2.9, 4],
    ]);
    expect(bowl(logic).some(({ type }) => type === 'fell')).toBe(false);
  });

  it('hüpfen rettet, solange die Kugel darunter durchrollt', () => {
    const logic = make();
    stage(logic, [
      [0, 2],
      [2.9, 1],
      [2.9, 4],
    ]);
    run(logic, 0.7);
    logic.press(1);
    run(logic, R.windS);
    logic.release(1);
    // Kurz vor der Kugel abheben.
    while (logic.ball && logic.ball.z < 0) logic.step(STEP);
    logic.press(2);
    expect(run(logic, 1).some(({ type }) => type === 'fell')).toBe(false);
  });

  it('Kronen zählen für den, der sie einsammelt', () => {
    const logic = make();
    run(logic, 1);
    const [pin] = logic.pins;
    const [crown] = logic.crowns;
    if (!pin || !crown) throw new Error('Kegel und Krone erwartet');
    const had = logic.board.get(pin.slot);
    Object.assign(pin, { x: crown.x, z: crown.z });
    crown.readyAt = 0;
    logic.step(STEP);
    expect(logic.board.get(pin.slot)).toBeGreaterThan(had);
  });
});
