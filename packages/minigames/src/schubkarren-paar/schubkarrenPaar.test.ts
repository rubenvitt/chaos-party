import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { BARROW_RULES as R, BarrowLogic } from './logic.ts';

const STEP = 1 / 60;
// Ohne Aufstellung spielen 1 und 4 gegen 2 und 3.
const make = (seed = 3) => new BarrowLogic([1, 2, 3, 4], createMinigameRng(seed), 45_000);
function run(logic: BarrowLogic, seconds: number) {
  return Array.from({ length: Math.round(seconds * 60) }, () => logic.step(STEP)).flat();
}

describe('Schubkarren-Paar', () => {
  it('jede Person bewegt nur ihre Achse', () => {
    const logic = make();
    const [cart] = logic.carts;
    const { x, z } = logic.steering(0);
    expect(x).not.toBe(z);
    logic.setStick(x, 0, 1);
    logic.setStick(z, 1, 0);
    run(logic, 0.5);
    expect([cart.x, cart.z]).toEqual([-4.8, 0]);
    logic.setStick(x, 1, 0);
    run(logic, 0.5);
    expect(cart.x).toBeGreaterThan(-4.2);
    expect(cart.z).toBeCloseTo(0, 5);
  });

  it('legt jemand das Handy weg, steuert die andere Person beide Achsen', () => {
    const logic = make();
    logic.setStick(1, 0.5, 0);
    run(logic, 4.2);
    expect(logic.steering(0)).toEqual({ x: 1, z: 1 });
    logic.setStick(4, 0, 1);
    expect(logic.steering(0)).toEqual({ x: 1, z: 4 });
  });

  it('eine volle Fuhre zählt viel, danach tauschen die Aufgaben', () => {
    const logic = make();
    const [cart] = logic.carts;
    const before = logic.steering(0);
    Object.assign(cart, { ...R.stables[0], load: R.hold });
    expect(logic.step(STEP)).toContainEqual({ type: 'home', cart, bales: R.hold });
    expect(logic.sides).toEqual([R.worth[3], 0]);
    expect(R.worth[3]).toBeGreaterThan(2 * R.worth[1]);
    expect(logic.steering(0)).toEqual({ x: before.z, z: before.x });
  });

  it('beim Zusammenstoß verliert die langsamere Karre einen Ballen', () => {
    const logic = make();
    const [slow, fast] = logic.carts;
    Object.assign(slow, { x: -0.7, z: 2.6, load: 2 });
    Object.assign(fast, { x: 0.7, z: 2.6, vx: -4.5, load: 2 });
    expect(logic.step(STEP)).toContainEqual({ type: 'drop', cart: slow });
    expect(slow.load).toBe(1);
  });
});
