import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { RALLY_RULES as R, RallyLogic, rallySpeed } from './logic.ts';

const STEP = 1 / 60;

function game() {
  const logic = new RallyLogic([1, 2], createMinigameRng(8), 45_000);
  const [me, other] = logic.runners;
  if (!me || !other) throw new Error('Läufer fehlen');
  return { logic, me, other };
}

function wait(logic: RallyLogic, seconds: number) {
  const events = [];
  for (let i = 0; i < seconds * 60; i++) events.push(...logic.step(STEP));
  return events;
}

describe('Beeren-Rally', () => {
  it('jede Beere bremst, aber nie bis zum Stillstand', () => {
    expect(rallySpeed(0)).toBe(R.speed);
    expect(rallySpeed(4)).toBeLessThan(rallySpeed(3));
    expect(rallySpeed(R.capacity)).toBeGreaterThanOrEqual(R.minSpeed);
  });

  it('am Busch füllt sich der Korb bis zum Rand, unterwegs nicht', () => {
    const { logic, me } = game();
    wait(logic, 1);
    expect(me.basket).toBe(0);
    me.x = R.bushX + 0.5;
    wait(logic, R.pickEveryS * (R.capacity + 3));
    expect(me.basket).toBe(R.capacity);
  });

  it('B leert nur am eigenen Nest', () => {
    const { logic, me, other } = game();
    me.basket = 5;
    Object.assign(me, { x: 0, z: 0 });
    expect(logic.empty(1)).toEqual([]);
    Object.assign(me, other.nest);
    expect(logic.empty(1)).toEqual([]);
    Object.assign(me, me.nest);
    expect(logic.empty(1)).toEqual([{ type: 'empty', who: me, berries: 5 }]);
    expect(logic.board.get(1)).toBe(5);
  });

  it('eine geworfene Beere lässt andere ausrutschen und kostet beide eine Beere', () => {
    const { logic, me, other } = game();
    // In der ersten Sekunde sind alle noch trittsicher.
    wait(logic, 1.5);
    Object.assign(me, { x: 0, z: 0, heading: Math.PI / 2, basket: 4 });
    Object.assign(other, { x: R.throwDistance, z: 0, basket: 3 });
    expect(logic.throwBerry(1)?.type).toBe('throw');
    expect(me.basket).toBe(3);
    expect(logic.throwBerry(1)).toBeNull();
    const events = wait(logic, R.throwS + 0.1);
    expect(events).toContainEqual({ type: 'slip', who: other });
    expect(other.basket).toBe(2);
    expect(logic.tally.get(1, 'falle')).toBe(1);
    // Nach dem Aufstehen ist man kurz trittsicher.
    expect(wait(logic, R.slipS + 0.5).filter((event) => event.type === 'slip')).toEqual([]);
  });

  it('wer zuerst das Ziel erreicht, beendet das Rennen', () => {
    const { logic, me } = game();
    logic.board.set(1, R.goal - 3);
    me.basket = 4;
    Object.assign(me, me.nest);
    expect(logic.empty(1).map((event) => event.type)).toEqual(['empty', 'won']);
    expect(logic.finished).toBe(true);
    expect(logic.winner).toBe(1);
    expect(logic.step(STEP)).toEqual([]);
  });

  it('ohne Sieger endet es mit der Zeit', () => {
    const { logic } = game();
    wait(logic, 46);
    expect(logic.finished).toBe(true);
    expect(logic.winner).toBeNull();
  });
});
