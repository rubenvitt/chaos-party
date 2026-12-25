import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { CAT_RULES as R, CatLogic, type Runner } from './logic.ts';

const STEP = 1 / 60;
const make = () => new CatLogic([1, 2, 3, 4], createMinigameRng(3), 45_000, 1);
function mice(logic: CatLogic): [Runner, Runner] {
  const [a, b] = logic.mice;
  if (!a || !b) throw new Error('Mäuse erwartet');
  return [a, b];
}
/** Alle anderen weit weg, damit nur die Beteiligten zählen. */
function stage(logic: CatLogic): void {
  for (const cheese of logic.cheeses) Object.assign(cheese, { x: 0, z: -4 });
  logic.mice.forEach((mouse, i) => Object.assign(mouse, { x: -5 + i * 2, z: -2 }));
}

describe('Katz und Mäuse', () => {
  it('Käse zählt erst im Loch und bremst bis dahin', () => {
    const logic = make();
    stage(logic);
    const [mouse] = mice(logic);
    const free = logic.speedOf(mouse);
    mouse.cheese = 3;
    expect(logic.speedOf(mouse)).toBeLessThan(free * 0.6);
    logic.step(STEP);
    expect(logic.board.get(mouse.slot)).toBe(0);
    Object.assign(mouse, R.holes[0]);
    logic.step(STEP);
    expect(logic.board.get(mouse.slot)).toBe(3);
  });

  it('nur der Sprung fängt, im Loch ist man sicher', () => {
    const logic = make();
    stage(logic);
    const [mouse, hidden] = mice(logic);
    Object.assign(logic.cat, { x: 0, z: 0 });
    Object.assign(mouse, { x: 0.5, z: 0, cheese: 2 });
    logic.step(STEP);
    expect(logic.isTrapped(mouse)).toBe(false);
    logic.dash(1);
    logic.step(STEP);
    expect(logic.isTrapped(mouse)).toBe(true);
    expect(mouse.cheese).toBe(0);
    expect(logic.sides).toEqual([R.caught[2], 0]);
    Object.assign(hidden, R.holes[1]);
    Object.assign(logic.cat, { x: -5.2, z: -2.8 });
    logic.step(STEP);
    expect(logic.isTrapped(hidden)).toBe(false);
  });

  it('eine Freundin befreit aus dem Knäuel, danach gibt es Schonzeit', () => {
    const logic = make();
    stage(logic);
    const [mouse, friend] = mice(logic);
    mouse.trappedUntil = 5;
    Object.assign(friend, { x: mouse.x + 0.5, z: mouse.z });
    expect(logic.step(STEP).some(({ type }) => type === 'freed')).toBe(true);
    expect(mouse.safeUntil).toBeGreaterThan(logic.clock.time + 1);
  });
});
