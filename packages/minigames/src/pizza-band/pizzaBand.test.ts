import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { PIZZA_RULES as R, PizzaLogic, around } from './logic.ts';

const STEP = 1 / 60;
const make = (seed = 3) => new PizzaLogic([1, 2], createMinigameRng(seed), 45_000);

/** Dreht das Band so, dass Pizza 0 bei der Landung genau vor Slot 1 liegt, und wirft. */
function serve(logic: PizzaLogic, kind: number, off = 0): string[] {
  const baker = logic.baker(1);
  if (!baker) throw new Error('Bäcker fehlt');
  while (logic.clock.time < baker.readyAt[0]) logic.step(STEP);
  baker.hands[0] = kind;
  logic.angle = baker.angle - logic.speed * R.flightS + off;
  expect(logic.toss(1, 0)?.type).toBe('throw');
  const types: string[] = [];
  while (logic.flights.list.length > 0) types.push(...logic.step(STEP).map(({ type }) => type));
  return types;
}

describe('Pizza-Band', () => {
  it('passender Belag zählt, der letzte macht die Pizza fertig', () => {
    const logic = make();
    const wants = [...(logic.pizzas[0]?.desk.wants ?? [])];
    const seen = wants.flatMap((kind) => serve(logic, kind));
    expect(seen).toEqual([...wants.slice(1).map(() => 'top'), 'finish']);
    expect(logic.board.get(1)).toBe(wants.length * R.topping + R.finish);
    // Eine neue Pizza rollt erst nach.
    expect(logic.pizzas[0]?.freshAt).toBeGreaterThan(logic.clock.time);
  });

  it('was keiner bestellt hat, kostet Punkte', () => {
    const logic = make();
    const wants = logic.pizzas[0]?.desk.wants ?? [];
    logic.board.add(1, 10);
    const wrong = [0, 1, 2, 3, 4].find((kind) => !wants.includes(kind)) ?? 0;
    expect(serve(logic, wrong)).toEqual(['wrong']);
    expect(logic.board.get(1)).toBe(10 - R.wrong);
  });

  it('zwischen zwei Pizzen landet der Belag auf dem Band', () => {
    const logic = make();
    expect(serve(logic, 0, Math.PI / R.pizzas)).toEqual(['miss']);
    expect(logic.board.get(1)).toBe(0);
  });

  it('das Band wird schneller, und die Hand bekommt nie zweimal dasselbe', () => {
    const logic = make();
    const start = logic.speed;
    const baker = logic.baker(1);
    while (!logic.finished) {
      const before = baker?.hands[1];
      if (logic.toss(1, 1)) expect(baker?.hands[1]).not.toBe(before);
      logic.step(STEP);
    }
    expect(logic.speed).toBeGreaterThan(start * 1.5);
    expect(around(Math.PI * 2 + 0.5)).toBeCloseTo(0.5);
  });
});
