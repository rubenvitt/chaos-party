import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { SUB_RULES, SubLogic, type Sub, type SubEvent } from './logic.ts';

const R = SUB_RULES;
const STEP = 1 / 60;

function make(slots: readonly Slot[] = [1], seed = 3): { logic: SubLogic; sub: Sub } {
  const logic = new SubLogic(slots, createMinigameRng(seed), 45_000);
  const sub = logic.subs[0];
  if (!sub) throw new Error('kein Boot');
  return { logic, sub };
}

function run(logic: SubLogic, seconds: number): SubEvent[] {
  const events: SubEvent[] = [];
  for (let t = 0; t < seconds; t += STEP) events.push(...logic.step(STEP));
  return events;
}

describe('Mini-U-Boot', () => {
  it('am Grund liegen die großen Perlen', () => {
    const { logic, sub } = make();
    logic.pearls.splice(0, Infinity, {
      ...{ id: 90, x: 0, y: 0.45, worth: R.big, rest: 0.45, freeAt: 0 },
    });
    Object.assign(sub, { x: 0, y: R.floor });
    expect(run(logic, STEP)[0]).toMatchObject({ type: 'pearl', slot: 1 });
    expect(logic.board.get(1)).toBe(R.big);
    for (const { worth, y } of make([1], 9).logic.pearls) expect(worth === R.big).toBe(y < R.deepY);
  });

  it('unten geht die Luft aus, oben kommt sie zurück', () => {
    const { logic, sub } = make();
    logic.pearls.length = 0;
    logic.board.set(1, 5);
    Object.assign(sub, { y: 2, air: 0.31 });
    logic.steer(1, 0, -1);
    const types = run(logic, 0.31 * R.airS + 0.2).map(({ type }) => type);
    expect(types).toContain('low');
    expect(types).toContain('faint');
    expect(logic.helpless(sub)).toBe(true);
    logic.steer(1, 0, 1);
    run(logic, 5);
    expect(sub.y).toBeGreaterThan(R.breatheY);
    expect(sub.air).toBe(1);
  });

  it('eine Blase trägt den Getroffenen hoch und schüttelt eine Perle heraus', () => {
    const { logic } = make([1, 2]);
    logic.pearls.length = 0;
    const [blue, orange] = logic.subs;
    if (!blue || !orange) throw new Error('zu wenige Boote');
    Object.assign(blue, { x: -2, y: 2, way: 1 });
    Object.assign(orange, { x: 1.5, y: 2 });
    logic.board.set(2, 4);
    expect(logic.press(1)).toMatchObject({ type: 'shoot', slot: 1 });
    expect(logic.press(1)).toBeNull();
    const caught = run(logic, 0.6).find(({ type }) => type === 'caught');
    expect(caught).toEqual({ type: 'caught', slot: 2, by: 1 });
    expect(logic.board.get(2)).toBe(3);
    run(logic, 0.4);
    expect(orange.y).toBeGreaterThan(2.8);
  });

  it('bleibt immer im Becken', () => {
    const { logic } = make([1, 2, 3, 4], 6);
    const rng = createMinigameRng(2);
    while (!logic.finished) {
      if (rng.next() < 0.05) {
        for (const { slot } of logic.subs)
          logic.steer(slot, rng.next() * 2 - 1, rng.next() * 2 - 1);
      }
      logic.step(STEP);
      for (const { x, y } of logic.subs) {
        expect(Math.abs(x)).toBeLessThan(R.halfX + 0.1);
        expect(y).toBeLessThan(R.surface + R.radius);
      }
    }
  });
});
