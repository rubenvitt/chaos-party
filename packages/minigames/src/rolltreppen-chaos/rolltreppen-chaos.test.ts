import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { ROLL_RULES as R, RollLogic, type RollEvent } from './logic.ts';

const STEP = 1 / 60;

function game() {
  const logic = new RollLogic([1, 2], createMinigameRng(7), 60_000);
  const me = logic.shopper(1);
  const other = logic.shopper(2);
  if (!me || !other) throw new Error('Spieler fehlt');
  return { logic, me, other };
}
function run(logic: RollLogic, seconds: number): RollEvent[] {
  return Array.from({ length: Math.round(seconds / STEP) }, () => logic.step(STEP)).flat();
}

describe('Rolltreppen-Chaos', () => {
  /** Stellt sich vor eine Treppe, die hoch- bzw. runterfährt, und steigt auf. */
  function board(up: boolean) {
    const { logic, me } = game();
    const stair = logic.stairs.find((one) => one.level === 0 && one.up === up);
    me.x = stair?.foot ?? 0;
    logic.steer(1, 0, 1);
    logic.step(STEP);
    return { logic, me };
  }

  it('hoch geht es flott, gegen die Fahrtrichtung kommt man nicht an', () => {
    const right = board(true);
    expect(run(right.logic, 1.1)).toContainEqual({ type: 'top', slot: 1 });
    expect(right.me.floor).toBe(1);
    const wrong = board(false);
    expect(run(wrong.logic, 1.1)).toContainEqual({ type: 'down', slot: 1 });
    expect(wrong.me.floor).toBe(0);
  });

  it('jeder Abschnitt hat immer eine Treppe hoch und eine runter', () => {
    const { logic } = game();
    for (let second = 0; second < 50; second++) {
      run(logic, 1);
      for (let level = 0; level < R.levels; level++) {
        const ups = logic.stairs.filter((stair) => stair.level === level && stair.up);
        expect(ups.length).toBeGreaterThanOrEqual(1);
        expect(ups.length).toBeLessThan(R.perLevel);
      }
    }
  });

  it('dreht nie ohne Vorwarnung um', () => {
    const { logic } = game();
    const types = run(logic, 30).flatMap((event) => ('level' in event ? [event] : []));
    for (let level = 0; level < R.levels; level++) {
      const mine = types.filter((event) => event.level === level).map(({ type }) => type);
      expect(mine.length).toBeGreaterThan(4);
      mine.forEach((type, index) => {
        expect(type).toBe(index % 2 === 0 ? 'warn' : 'flip');
      });
    }
  });

  it('auf dem Dach geht es per Rutschstange zurück ins Erdgeschoss', () => {
    const { logic, me } = game();
    const stair = logic.stairs.find((one) => one.level === R.levels - 1 && one.up) ?? null;
    Object.assign(me, { floor: R.levels - 1, stair, along: 0.98 });
    logic.steer(1, 0, 1);
    expect(run(logic, 0.2)).toContainEqual({ type: 'roof', slot: 1 });
    expect([me.floor, me.distance, logic.sliding(me)]).toEqual([0, R.levels, true]);
  });
});
