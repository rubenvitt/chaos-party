import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { CART_RULES, CartLogic, SHELVES, TILLS, type Cart } from './logic.ts';

const R = CART_RULES;
const STEP = 1 / 60;

function make(slots: readonly Slot[] = [1], seed = 3): { logic: CartLogic; cart: Cart } {
  const logic = new CartLogic(slots, createMinigameRng(seed), 45_000);
  const cart = logic.carts[0];
  if (!cart) throw new Error('kein Wagen');
  return { logic, cart };
}

describe('Einkaufswagen', () => {
  it('erst Anlauf, dann aufspringen und losrollen', () => {
    const { logic, cart } = make();
    logic.ware.length = 0;
    expect(logic.press(1)).toBeNull();
    logic.steer(1, 1, 0);
    for (let n = 0; n < 40; n++) logic.step(STEP);
    expect(logic.press(1)).toEqual({ type: 'ride', slot: 1 });
    expect(Math.hypot(cart.vx, cart.vz)).toBeCloseTo(R.roll.speed, 5);
    expect(logic.press(1)).toEqual({ type: 'off', slot: 1 });
    expect(cart.riding).toBe(false);
  });

  it('wer ins Regal rollt, ist benommen und verliert die letzte Ware', () => {
    const { logic, cart } = make();
    logic.ware.length = 0;
    const [shelf] = SHELVES;
    if (!shelf) throw new Error('kein Regal');
    const z = shelf.z - shelf.halfZ - R.radius - 0.05;
    Object.assign(cart, { x: shelf.x, z, vx: 0, vz: 8, heading: 0, riding: true, load: [1, 3] });
    const before = logic.ware.length;
    expect(logic.step(STEP)).toContainEqual({ type: 'crash', slot: 1 });
    expect(cart.load).toEqual([1]);
    expect(logic.dizzy(cart)).toBe(true);
    expect(logic.ware.filter(({ worth }) => worth === 3).length).toBeGreaterThanOrEqual(1);
    expect(logic.ware.length).toBeGreaterThan(before);
  });

  it('an der Kasse zählt der Wagen, und bei vollem Einkauf ist Schluss', () => {
    const { logic, cart } = make([1, 2]);
    Object.assign(cart, { ...TILLS[0], load: [1, 1, 3] });
    expect(logic.step(STEP)).toContainEqual({ type: 'pay', slot: 1, points: 5 });
    expect(cart.load).toEqual([]);
    logic.board.set(1, R.goal - 1);
    cart.load = [3];
    expect(logic.step(STEP)).toContainEqual({ type: 'done', slot: 1 });
    expect(logic.board.get(1)).toBe(R.goal);
    expect(logic.finished).toBe(true);
  });

  it('legt Ware nur dorthin, wo man sie erreicht', () => {
    for (let seed = 1; seed < 20; seed++) {
      const { logic } = make([1, 2, 3, 4], seed);
      expect(logic.ware.length).toBeGreaterThan(R.ware - 3);
      for (const { x, z } of logic.ware) {
        for (const s of SHELVES) {
          const free = Math.abs(x - s.x) > s.halfX + 0.6 || Math.abs(z - s.z) > s.halfZ + 0.6;
          expect(free).toBe(true);
        }
      }
    }
  });
});
