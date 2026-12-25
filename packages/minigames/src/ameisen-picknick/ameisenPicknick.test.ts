import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { PICNIC_RULES as R, PicnicLogic } from './logic.ts';

const STEP = 1 / 60;
const make = (seed = 3) => new PicnicLogic([1, 2, 3, 4], createMinigameRng(seed), 45_000);

function run(logic: PicnicLogic, seconds: number) {
  return Array.from({ length: Math.round(seconds * 60) }, () => logic.step(STEP)).flat();
}

/** Person 1 steht draußen im Gras mit einem Stück in der Hand. */
function holding(logic: PicnicLogic) {
  const who = logic.guest(1);
  const [food] = logic.foods;
  if (!who || !food) throw new Error('Person oder Essen fehlt');
  Object.assign(who, { x: 5.5, z: 0 });
  Object.assign(food, { at: 'gras', x: 5.5, z: 0 });
  expect(logic.step(STEP)).toContainEqual({ type: 'pick', who });
  return { who, food };
}

describe('Ameisen-Picknick', () => {
  it('Pusten nimmt der Ameise das Essen ab und verjagt sie', () => {
    const logic = make();
    const who = logic.guest(1);
    const [food] = logic.foods;
    if (!who || !food) throw new Error('Person oder Essen fehlt');
    Object.assign(who, { x: 5, z: 0, heading: Math.PI / 2 });
    food.at = 'ameise';
    const hole = { x: 7, z: 0 };
    const ant = { id: 9, x: 6.4, z: 0, heading: 0, food, fleeUntil: 0, hole };
    const behind = { ...ant, id: 10, x: 3.5, food: null };
    logic.ants.push(ant, behind);
    expect(logic.puff(1).map(({ type }) => type)).toEqual(['puff', 'shoo']);
    expect([food.at, ant.food]).toEqual(['gras', null]);
    expect(logic.board.get(1)).toBe(R.shoo);
    expect(logic.puff(1)).toEqual([]);
  });

  it('zurück auf der Decke zählt das Stück wieder für alle', () => {
    const logic = make();
    const { food, who } = holding(logic);
    const all = logic.shared;
    Object.assign(who, { x: 0, z: 0 });
    expect(logic.step(STEP)).toContainEqual({ type: 'saved', who });
    expect([food.at, logic.shared, logic.board.get(1)]).toEqual(['decke', all, R.saved]);
  });

  it('Naschen bringt gleich Punkte, kostet die Gruppe aber das Stück und macht träge', () => {
    const logic = make();
    const { food, who } = holding(logic);
    const all = logic.shared;
    expect(logic.snack(1)?.type).toBe('snack');
    expect(logic.foods).not.toContain(food);
    expect([logic.shared, logic.board.get(1)]).toEqual([all - 1, R.snack]);
    const way = (from: number) => {
      who.x = from;
      logic.setStick(1, -1, 0);
      run(logic, 0.5);
      return from - who.x;
    };
    const full = way(6);
    run(logic, R.fullS);
    expect(way(6)).toBeGreaterThan(full * 1.3);
    expect(logic.snack(1)).toBeNull();
  });

  it('schaut niemand hin, tragen die Ameisen alles weg', () => {
    const logic = make();
    expect(logic.tier).toBe(3);
    expect(run(logic, 45).some(({ type }) => type === 'stolen')).toBe(true);
    expect(logic.tier).toBe(0);
  });
});
