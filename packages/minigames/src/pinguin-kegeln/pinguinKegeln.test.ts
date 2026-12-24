import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { PINGUIN_RULES as R, KegelLogic } from './logic.ts';

const STEP = 1 / 60;

function game(count: 2 | 4 = 2) {
  const slots = ([1, 2, 3, 4] as const).slice(0, count);
  const logic = new KegelLogic(slots, createMinigameRng(6), 35_000);
  const [who, other] = logic.penguins;
  if (!who || !other) throw new Error('Spieler fehlen');
  return { logic, who, other };
}

function run(logic: KegelLogic, seconds: number) {
  const events = [];
  for (let i = 0; i < seconds * 60; i++) events.push(...logic.step(STEP));
  return events;
}

let nextId = 900;
const standing = (x: number, gold: boolean) => {
  return { id: nextId++, x, z: 0, vx: 0, vz: 0, downAt: null, by: null, double: false, gold };
};

describe('Pinguin-Kegeln', () => {
  it('der Stick gibt nur Schwung, die Bande wirft gebremst zurück', () => {
    const { logic, who } = game();
    Object.assign(who, { x: R.halfX - 0.55, z: 0, vx: 6, vz: 0 });
    expect(logic.step(STEP)).toContainEqual({ type: 'bank', who });
    expect(who.vx).toBeLessThan(-2);
    expect(who.vx).toBeGreaterThan(-6 * R.bank.keep);
    expect(logic.isDouble(who)).toBe(true);
    run(logic, R.bank.doubleS + 0.1);
    expect(logic.isDouble(who)).toBe(false);
  });

  it('Kegel zählen 1, der goldene 5 und nach einer Bande doppelt', () => {
    for (const [gold, bankUntil, points] of [
      [false, 9, 1],
      [true, 0, R.goldPoints],
      [true, 9, R.goldPoints * 2],
    ] as const) {
      const { logic, who, other } = game();
      Object.assign(other, { x: -6, z: 3 });
      Object.assign(who, { x: 0, z: 0, vx: 4, vz: 0, bankUntil });
      logic.pins.push(standing(0.9, gold));
      logic.step(STEP);
      expect(logic.board.get(1)).toBe(points);
    }
  });

  it('umgestoßene Kegel stoßen weitere um, alle zählen für den Auslöser', () => {
    const { logic, who, other } = game();
    Object.assign(other, { x: -6, z: 3 });
    Object.assign(who, { x: 0, z: 0, vx: 7, vz: 0 });
    logic.pins.push(standing(1.05, false), standing(2.3, false));
    run(logic, 0.4);
    expect(logic.board.get(1)).toBeGreaterThanOrEqual(2);
  });

  it('wer mehr Schwung hat, rammt den anderen um; dann ist der kurz geschützt', () => {
    const { logic, who, other } = game();
    Object.assign(who, { x: 0, z: 0, vx: 7, vz: 0 });
    Object.assign(other, { x: 0.95, z: 0, vx: 0, vz: 0 });
    expect(logic.step(STEP)).toContainEqual({ type: 'ram', by: who, who: other });
    expect(logic.board.get(1)).toBe(R.ram.points);
    Object.assign(who, { x: other.x - 0.95, vx: 7 });
    logic.step(STEP);
    expect(logic.board.get(1)).toBe(R.ram.points);
  });
});
