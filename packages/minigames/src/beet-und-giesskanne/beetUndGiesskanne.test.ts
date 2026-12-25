import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { ACKER, BEET_RULES as R, BeetLogic, type BeetEvent } from './logic.ts';

const STEP = 1 / 60;
const make = (slots: readonly Slot[] = [1, 2]) =>
  new BeetLogic(slots, createMinigameRng(3), 45_000);
const run = (logic: BeetLogic, seconds: number) => {
  const events: BeetEvent[] = [];
  for (let t = 0; t < seconds; t += STEP) events.push(...logic.step(STEP));
  return events;
};
const put = (logic: BeetLogic, slot: Slot, x: number, z: number) =>
  Object.assign(logic.gardener(slot) ?? {}, { x, z, busyUntil: 0 });

describe('Beet und Gießkanne', () => {
  it('nur gegossene Blumen wachsen, bis zur Riesenblume', () => {
    const logic = make();
    put(logic, 1, -5.5, 3.5);
    expect(logic.plant(1)).toMatchObject({ type: 'plant', slot: 1 });
    expect(logic.plant(1)).toBeNull();
    run(logic, R.growS + 0.2);
    expect(logic.board.entries()[0]?.score).toBe(R.values[1]);
    for (const stage of [2, 3] as const) {
      expect(logic.pour(1)).toMatchObject({ type: 'pour', cells: 1 });
      expect(run(logic, R.growS + 0.2)).toContainEqual(
        expect.objectContaining({ type: 'bloom', stage }),
      );
    }
    expect(logic.board.entries()[0]?.score).toBe(R.values[3]);
  });

  it('auf fremden Beeten und im Teich pflanzt niemand', () => {
    const logic = make();
    put(logic, 1, -5.5, 3.5);
    logic.plant(1);
    put(logic, 2, -5.5, 3.5);
    expect(logic.plant(2)).toBeNull();
    put(logic, 2, 0.2, 0.2);
    expect(logic.plant(2)).toBeNull();
  });

  it('die Kanne wird leer und füllt sich nur am Teich', () => {
    const logic = make();
    put(logic, 1, -5.5, 3.5);
    for (let n = 0; n < R.can; n++) {
      logic.pour(1);
      run(logic, R.pourS + 0.05);
    }
    expect(logic.pour(1)).toEqual({ type: 'empty', slot: 1 });
    run(logic, 2);
    expect(logic.gardener(1)?.can).toBe(0);
    put(logic, 1, 0, 1.8);
    expect(run(logic, R.can * R.refillS + 0.2)).toContainEqual({
      type: 'refill',
      slot: 1,
      full: true,
    });
  });

  it('Hasen gehen ans größte Beet, nur dessen Besitzer verscheucht sie', () => {
    const logic = make();
    const cells = ACKER.where(({ x, z }) => x < -4 && z > 2);
    logic.beds.claimAll(cells, 1);
    for (const cell of cells) logic.stages[cell] = 1;
    put(logic, 1, 6, -4);
    put(logic, 2, -5.5, 3.5);
    const events = run(logic, R.rabbitFirstS + 5);
    expect(events).toContainEqual(expect.objectContaining({ type: 'bite', slot: 1 }));
    expect(events.some(({ type }) => type === 'scared')).toBe(false);
    logic.beds.claimAll(cells, 1);
    for (const cell of cells) logic.stages[cell] = 1;
    const rabbit = { id: 99, x: -5, z: 3, heading: 0, bites: 0, biteAt: null, leaving: false };
    logic.rabbits.splice(0, logic.rabbits.length, rabbit);
    put(logic, 1, -5.2, 3);
    expect(run(logic, 0.1)).toContainEqual(expect.objectContaining({ type: 'scared', slot: 1 }));
    expect(rabbit.leaving).toBe(true);
  });
});
