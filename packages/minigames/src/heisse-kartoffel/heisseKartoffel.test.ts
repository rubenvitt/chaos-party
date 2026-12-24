import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { KARTOFFEL_RULES as R, KartoffelLogic, type Potato } from './logic.ts';

const STEP = 1 / 60;

/** Runde mit genau einer Kartoffel bei Platz 1. */
function game(fields: Partial<Potato> = {}) {
  const logic = new KartoffelLogic([1, 2, 3], createMinigameRng(1), 40_000);
  while (logic.potatoes.length === 0) logic.step(STEP);
  const potato: Potato = {
    id: 50,
    holder: 1,
    flight: null,
    age: 0,
    fuse: 30,
    glowing: true,
    changedAt: logic.clock.time,
    changeAt: logic.clock.time + 0.6,
    ...fields,
  };
  logic.potatoes = [potato];
  return { logic, potato };
}
function wait(logic: KartoffelLogic, seconds: number) {
  const events = [];
  const until = logic.clock.time + seconds;
  while (logic.clock.time < until) events.push(...logic.step(STEP));
  return events;
}

describe('Heiße Kartoffel', () => {
  it('im Glühen wandert sie weiter, heißer zählt mehr', () => {
    const cold = game();
    expect(cold.logic.pass(1)).toMatchObject({ type: 'pass', level: 1, points: R.worth[0] });
    expect(cold.potato.holder).toBe(2);
    const hot = game({ age: R.levelS * 3 + 0.1 });
    expect(hot.logic.pass(1)).toMatchObject({ level: 4, points: R.worth[3] });
  });

  it('im Dunkeln verbrennt man sich die Finger', () => {
    const { logic, potato } = game({ glowing: false, changedAt: -9, changeAt: 9 });
    expect(logic.pass(1)).toEqual({ type: 'ouch', slot: 1 });
    potato.glowing = true;
    expect(logic.pass(1)).toBeNull();
    wait(logic, R.burnS + 0.05);
    expect(logic.pass(1)).toMatchObject({ type: 'pass' });
  });

  it('knapp nach dem Glühen gilt noch', () => {
    const { logic, potato } = game();
    while (potato.glowing) logic.step(STEP);
    wait(logic, 0.08);
    expect(logic.pass(1)).toMatchObject({ type: 'pass' });
  });

  it('platzt sie, verliert man Punkte, aber nie unter null', () => {
    const { logic } = game({ fuse: 0.2 });
    logic.board.set(1, 3);
    expect(wait(logic, 0.3)).toContainEqual({ type: 'burst', slot: 1 });
    expect(logic.board.get(1)).toBe(0);
    // Danach kommt eine frische ins Spiel.
    expect(wait(logic, R.respawnS + 0.1).some((event) => event.type === 'serve')).toBe(true);
  });
});
