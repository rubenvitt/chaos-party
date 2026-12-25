import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { LAUNDRY_RULES as R, LaundryLogic } from './logic.ts';

const STEP = 1 / 60;
const make = (seed = 3) => new LaundryLogic([1, 2, 3, 4], createMinigameRng(seed), 45_000);

function run(logic: LaundryLogic, seconds: number) {
  return Array.from({ length: Math.round(seconds * 60) }, () => logic.step(STEP)).flat();
}

/** Person 1 mit so vielen Stücken auf dem Arm. */
function loaded(logic: LaundryLogic, count: number, wet = false) {
  const who = logic.helper(1);
  if (!who) throw new Error('Person fehlt');
  for (const cloth of logic.cloths.slice(0, count)) {
    Object.assign(cloth, { at: 'arm', kind: 2, wet });
    who.pile.push(cloth);
  }
  return who;
}

describe('Wäsche vorm Gewitter', () => {
  it('pflückt das nächste Stück, ein Griff ins Leere lässt stolpern', () => {
    const logic = make();
    const who = logic.helper(1);
    const [cloth] = logic.cloths;
    if (!who || !cloth) throw new Error('Person oder Wäsche fehlt');
    who.x = cloth.x;
    expect(logic.press(1)?.type).toBe('pluck');
    expect([cloth.at, who.pile.length]).toEqual(['arm', 1]);
    run(logic, R.pluckS + 0.02);
    who.x = R.basket + 1.5;
    expect(logic.press(1)).toBeNull();
    expect(who.startledUntil).toBeGreaterThan(logic.clock.time);
  });

  it('trocken zählt für alle, nass nur noch für einen selbst', () => {
    for (const wet of [false, true]) {
      const logic = make();
      const who = loaded(logic, 2, wet);
      who.x = R.basket;
      const events = logic.step(STEP);
      const points = 2 * (wet ? R.wet : R.worth[2]);
      expect(events).toContainEqual({ type: 'basket', who, points });
      expect([logic.board.get(1), logic.shared]).toEqual([points, wet ? 0 : points]);
    }
  });

  it('die Bö nimmt Laufenden die halbe Ladung, wer steht, behält alles', () => {
    const carry = (stick: number) => {
      const logic = make();
      const who = loaded(logic, 4);
      who.x = 4;
      run(logic, logic.gustAt - 0.1);
      logic.setStick(1, stick);
      run(logic, 0.3);
      return who.pile.length;
    };
    expect([carry(0), carry(1)]).toEqual([4, 2]);
  });

  it('jede Bö weht gerettete Wäsche als neue herüber, der Regen macht liegende nass', () => {
    const logic = make();
    for (const cloth of logic.cloths) cloth.at = 'korb';
    run(logic, logic.gustAt + 0.05);
    const fresh = logic.cloths.filter(({ at }) => at === 'boden');
    expect(fresh).toHaveLength(R.blownIn[2]);
    expect(fresh.every(({ wet }) => !wet)).toBe(true);
    const [first] = fresh;
    run(logic, 44 - logic.clock.time);
    expect(first?.wet).toBe(true);
  });
});
