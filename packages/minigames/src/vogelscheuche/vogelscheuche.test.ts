import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { SCARE_RULES as R, ScareLogic, type Bird } from './logic.ts';

const STEP = 1 / 60;
const make = () => new ScareLogic([1, 2], createMinigameRng(3), 45_000, 1);
function only(logic: ScareLogic): Bird {
  const [bird] = logic.birds;
  if (!bird) throw new Error('Krähe erwartet');
  return bird;
}
function run(logic: ScareLogic, seconds: number): void {
  for (let i = 0; i < seconds * 60; i++) logic.step(STEP);
}

describe('Vogelscheuche', () => {
  it('bewegt sich nur, solange keine Krähe hinsieht', () => {
    const logic = make();
    const bird = only(logic);
    Object.assign(bird, { x: 0, z: -3, heading: 0 });
    logic.setStick(1, 1, 0);
    run(logic, 0.5);
    expect(logic.watched).toBe(true);
    expect(logic.scarecrow.x).toBe(0);
    bird.heading = Math.PI;
    run(logic, 0.5);
    expect(logic.scarecrow.x).toBeGreaterThan(0.5);
  });

  it('wer nur herumsteht und starrt, nickt ein', () => {
    const logic = make();
    const bird = only(logic);
    Object.assign(bird, { x: 0, z: -3, heading: 0 });
    run(logic, R.dozeS + 0.1);
    expect(logic.sees(bird)).toBe(false);
    logic.setStick(2, 0, 0.5);
    logic.step(STEP);
    expect(logic.sees(bird)).toBe(true);
  });

  it('wer pickt, bekommt Körner und sieht nichts', () => {
    const logic = make();
    const bird = only(logic);
    Object.assign(bird, { ...R.corn[0] });
    logic.press(2);
    run(logic, R.peckS + 0.1);
    expect(logic.sees(bird)).toBe(false);
    expect(logic.board.get(2)).toBe(1);
  });

  it('das Buh wirkt auch unter Beobachtung, hat aber eine lange Pause', () => {
    const logic = make();
    const bird = only(logic);
    run(logic, 1.6);
    const { x, z } = logic.scarecrow;
    Object.assign(bird, { x, z: z - 1.5, heading: 0 });
    logic.press(1);
    expect(logic.step(STEP).map(({ type }) => type)).toEqual(['boo', 'scared']);
    expect(logic.isAway(bird)).toBe(true);
    logic.press(1);
    expect(logic.step(STEP)).toEqual([]);
  });
});
