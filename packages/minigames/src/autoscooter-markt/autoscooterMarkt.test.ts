import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { SCOOTER_RULES, ScooterLogic, type ScooterEvent } from './logic.ts';

const R = SCOOTER_RULES;
const STEP = 1 / 60;
const make = (slots: readonly Slot[] = [1, 2], seed = 3) =>
  new ScooterLogic(slots, createMinigameRng(seed), 40_000);

/** Blau fährt mit `speed` nach rechts auf Orange auf, das in Richtung `heading` schaut. */
function ram(logic: ScooterLogic, heading: number, speed: number): ScooterEvent[] {
  const [blue, orange] = logic.cars;
  if (!blue || !orange) throw new Error('keine Wagen');
  Object.assign(blue, { x: -R.radius, z: 0, vx: speed, vz: 0, heading: Math.PI / 2, spin: 0 });
  Object.assign(orange, { x: R.radius - 0.05, z: 0, vx: 0, vz: 0, heading, spin: 0 });
  return logic.step(STEP);
}

describe('Autoscooter-Markt', () => {
  it('ein Stoß ins Heck bringt Birnen, danach ist man kurz geschützt', () => {
    const logic = make();
    const loot = ram(logic, Math.PI / 2, 5).find(({ type }) => type === 'loot');
    expect(loot).toMatchObject({ by: 1, from: 2 });
    const bulbs = logic.board.get(1) - R.bulbs;
    expect(bulbs).toBeGreaterThan(2);
    expect(bulbs).toBeLessThanOrEqual(R.maxLoot);
    expect(logic.board.get(2)).toBe(R.bulbs - bulbs);
    ram(logic, Math.PI / 2, 5);
    expect(logic.board.get(1)).toBe(R.bulbs + bulbs);
  });

  it('in die Seite gibt es eine Birne, von vorn keine', () => {
    const side = make();
    ram(side, 0, 5);
    expect(side.board.get(1)).toBe(R.bulbs + 1);
    const front = make();
    const events = ram(front, -Math.PI / 2, 5);
    expect(front.board.get(1)).toBe(R.bulbs);
    // Frontal dreht sich der Langsamere und zeigt sein Heck.
    expect(events).toContainEqual({ type: 'spin', slot: 2 });
  });

  it('kündigt beide Eisphasen an, und auf Eis rutscht man quer weiter', () => {
    const slide = (floor: 'griffig' | 'eis'): number => {
      const logic = make([1]);
      const car = logic.car(1);
      if (!car) throw new Error('kein Wagen');
      while (logic.floor !== floor) logic.step(STEP);
      Object.assign(car, { x: -3, z: 0, vx: 4, vz: 0, heading: 0 });
      for (let n = 0; n < 30; n++) logic.step(STEP);
      return car.vx;
    };
    expect(slide('eis')).toBeGreaterThan(slide('griffig') + 1.5);
    const logic = make();
    const phases: string[] = [];
    while (!logic.finished) {
      for (const event of logic.step(STEP)) if (event.type === 'ice') phases.push(event.phase);
    }
    expect(phases).toEqual(['warn', 'on', 'off', 'warn', 'on', 'off']);
  });

  it('Birnen gehen nie verloren und niemand rutscht unter null', () => {
    const logic = make([1, 2, 3, 4], 8);
    const rng = createMinigameRng(5);
    while (!logic.finished) {
      if (rng.next() < 0.05) {
        for (const { slot } of logic.cars)
          logic.steer(slot, rng.next() * 2 - 1, rng.next() * 2 - 1);
      }
      logic.step(STEP);
    }
    const scores = logic.cars.map(({ slot }) => logic.board.get(slot));
    expect(scores.reduce((sum, score) => sum + score, 0)).toBe(4 * R.bulbs);
    expect(Math.min(...scores)).toBeGreaterThanOrEqual(0);
  });
});
