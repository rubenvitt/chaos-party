import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { curvePoints, FRISBEE_RULES as R, FrisbeeLogic, type FrisbeeEvent } from './logic.ts';

const STEP = 1 / 60;

/** Der eigene Hund sitzt still an dieser Stelle. */
function game(dogX: number, dogZ: number) {
  const logic = new FrisbeeLogic([1, 2], createMinigameRng(2), 45_000);
  const me = logic.player(1);
  const dog = logic.dog(1);
  const other = logic.dog(2);
  if (!me || !dog || !other) throw new Error('Aufbau fehlt');
  const still = { goalX: dogX, goalZ: dogZ, waitUntil: 99 };
  Object.assign(dog, { x: dogX, z: dogZ, ...still });
  Object.assign(other, { x: 5, z: 9, goalX: 5, goalZ: 9, waitUntil: 99 });
  return { logic, me, dog, other };
}
function wait(logic: FrisbeeLogic, seconds: number): FrisbeeEvent[] {
  const events: FrisbeeEvent[] = [];
  for (let n = 0; n < Math.round(seconds / STEP); n++) events.push(...logic.step(STEP));
  return events;
}

describe('Frisbee-Hund', () => {
  it('auf gerade Würfe hat der Hund keine Lust', () => {
    const { logic, me } = game(-2.75, 7);
    expect(me.x).toBeCloseTo(-2.75);
    logic.press(1);
    expect(wait(logic, 1.5).map(({ type }) => type)).toEqual(['yawn']);
    expect(logic.board.get(1)).toBe(0);
  });

  it('eine gelenkte Kurve zählt, umso mehr, je krummer sie ist', () => {
    const { logic, dog, me } = game(0, 0);
    me.aim = -0.5;
    logic.press(1);
    logic.setStick(1, 1);
    wait(logic, 0.9);
    // Dorthin, wo die Scheibe gleich ist.
    const { disc } = me;
    Object.assign(dog, { x: disc?.x, z: disc?.z, goalX: disc?.x, goalZ: disc?.z });
    const [caught] = wait(logic, 0.1);
    expect(caught?.type).toBe('catch');
    expect(logic.board.get(1)).toBeGreaterThanOrEqual(2);
    expect(curvePoints(0.2)).toBe(0);
    expect(curvePoints(R.minCurve)).toBe(1);
    expect(curvePoints(9)).toBe(R.maxPoints);
  });

  it('ein Würstchen lockt nur fremde Hunde und beschäftigt sie', () => {
    const { logic, dog, me, other } = game(-5, 9);
    me.sausageAt = 0;
    logic.press(1);
    wait(logic, 0.4);
    Object.assign(me.disc ?? {}, { x: 3.5, z: 7.5 });
    expect(logic.press(1)?.type).toBe('sausage');
    expect(logic.press(1)).toBeNull();
    const events = wait(logic, 1);
    expect(events.some((event) => event.type === 'eat' && event.dog === other)).toBe(true);
    expect(logic.isEating(other)).toBe(true);
    expect(dog.chasing).toBeNull();
  });
});
