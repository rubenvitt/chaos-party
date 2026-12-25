import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { HEN_RULES as R, HenLogic } from './logic.ts';

const STEP = 1 / 60;
const make = () => new HenLogic([1, 2, 3, 4], createMinigameRng(3), 45_000, 1);
function run(logic: HenLogic, seconds: number) {
  return Array.from({ length: Math.round(seconds * 60) }, () => logic.step(STEP)).flat();
}
/** Huhn in der Mitte, Küken am Rand, keine Körner. */
function stage(logic: HenLogic): void {
  logic.grains = [];
  Object.assign(logic.hen, { x: 0, z: 0, heading: 0 });
  logic.chicks.forEach((chick, i) => Object.assign(chick, { x: (i - 1) * 3, z: 6 }));
}

describe('Riesenhuhn', () => {
  it('Eier im Bauch machen das Huhn langsam', () => {
    const logic = make();
    logic.belly = 0;
    const light = logic.henSpeed;
    logic.belly = R.belly;
    expect(logic.henSpeed).toBeLessThan(light * 0.6);
  });

  it('das Ei liegt hinter dem Huhn und bekleckert, wer dicht folgt', () => {
    const logic = make();
    run(logic, 1.1);
    stage(logic);
    const [chick] = logic.chicks;
    if (!chick) throw new Error('Küken erwartet');
    Object.assign(chick, { x: 0, z: -1.6 });
    const laid = logic.press(1);
    expect(laid?.type === 'lay' && laid.at.z).toBeCloseTo(-0.9);
    const events = run(logic, R.fuseS + 0.05);
    expect(events.filter(({ type }) => type === 'splat')).toHaveLength(1);
    expect(logic.board.get(1)).toBe(R.hit[2]);
  });

  it('trifft das Ei niemanden, wird es zu Futter', () => {
    const logic = make();
    run(logic, 0.9);
    stage(logic);
    logic.press(1);
    run(logic, R.fuseS + 0.05);
    expect(logic.board.get(1)).toBe(0);
    expect(logic.grains.length).toBeGreaterThanOrEqual(R.dud[2]);
  });

  it('beim Laufen scharrt es Körner frei', () => {
    const logic = make();
    stage(logic);
    logic.belly = 0;
    logic.setStick(1, 1, 0);
    run(logic, 1.2);
    expect(logic.grains.length).toBeGreaterThan(0);
  });
});
