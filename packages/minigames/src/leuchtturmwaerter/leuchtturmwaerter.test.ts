import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { LIGHT_RULES as R, LightLogic, type Duck } from './logic.ts';

const STEP = 1 / 60;
const make = () => new LightLogic([1, 2, 3, 4], createMinigameRng(3), 45_000, 1);
function first(logic: LightLogic): Duck {
  const [duck] = logic.ducks;
  if (!duck) throw new Error('Ente erwartet');
  return duck;
}
function run(logic: LightLogic, seconds: number) {
  return Array.from({ length: Math.round(seconds * 60) }, () => logic.step(STEP)).flat();
}

describe('Leuchtturmwärter', () => {
  it('im Licht wird nur ertappt, wer sich bewegt', () => {
    const logic = make();
    const duck = first(logic);
    logic.angle = 0;
    Object.assign(duck, { x: 4, z: 0 });
    run(logic, 1);
    expect(duck.lit).toBe(true);
    expect(logic.sides).toEqual([0, 0]);
    logic.setStick(2, -1, 0);
    run(logic, R.graceS + 0.1);
    expect(logic.sides).toEqual([R.caught[2], 0]);
    expect(logic.isSwept(duck)).toBe(true);
  });

  it('wer die Insel erreicht, bekommt Punkte und startet neu am Ufer', () => {
    const logic = make();
    const duck = first(logic);
    logic.angle = Math.PI;
    Object.assign(duck, { x: R.island - 0.1, z: 0 });
    logic.step(STEP);
    expect(logic.board.get(duck.slot)).toBe(R.home[2]);
    run(logic, R.caughtS + 0.1);
    expect(Math.hypot(duck.x, duck.z)).toBeGreaterThan(R.shore - 0.5);
  });

  it('über das Ufer hinaus schwimmt niemand', () => {
    const logic = make();
    const duck = first(logic);
    logic.setStick(2, 1, 1);
    run(logic, 3);
    expect(Math.hypot(duck.x, duck.z)).toBeLessThanOrEqual(R.shore + 1e-6);
  });

  it('ist die Lampe aus, darf man schwimmen', () => {
    const logic = make();
    const duck = first(logic);
    logic.angle = 0;
    const events = run(logic, R.onS[2] + 0.05);
    expect(events.map(({ type }) => type)).toEqual(['flicker', 'off']);
    Object.assign(duck, { x: 5, z: 0 });
    logic.setStick(2, -1, 0);
    run(logic, R.offS[2] - 0.2);
    expect(logic.sides).toEqual([0, 0]);
    expect(duck.x).toBeLessThan(4.4);
  });
});
