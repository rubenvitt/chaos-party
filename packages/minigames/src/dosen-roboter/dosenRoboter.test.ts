import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { DOSEN_RULES as R, DosenLogic, type DosenEvent } from './logic.ts';

const STEP = 1 / 60;

/** Ein Roboter steht still in der Mitte des oberen Bretts, die anderen sind weg. */
function game() {
  const logic = new DosenLogic([1, 2], createMinigameRng(3), 45_000);
  const [me, other] = logic.throwers;
  const robot = logic.robots.find(({ shelf }) => shelf === 2);
  if (!me || !other || !robot) throw new Error('Aufbau fehlt');
  for (const each of logic.robots) if (each !== robot) each.downUntil = 99;
  Object.assign(robot, { x: 0, way: 0, nerve: 0.6 });
  Object.assign(me, { x: -4, y: R.shelves[0] });
  Object.assign(other, { x: 5, y: R.shelves[0] });
  return { logic, me, robot };
}
function wait(logic: DosenLogic, seconds: number): DosenEvent[] {
  const events: DosenEvent[] = [];
  for (let n = 0; n < Math.round(seconds / STEP); n++) events.push(...logic.step(STEP));
  return events;
}

describe('Dosen-Roboter', () => {
  it('oben zählt drei Punkte, der Ball braucht einen Moment', () => {
    const { logic, me, robot } = game();
    Object.assign(me, { x: 0, y: R.shelves[2] });
    logic.throwBall(1);
    wait(logic, R.flightS - 0.1);
    expect(logic.board.get(1)).toBe(0);
    expect(wait(logic, 0.2)).toContainEqual({ type: 'hit', robot, slot: 1, points: 3 });
    expect(logic.isUp(robot)).toBe(false);
  });

  it('wer zu lange zielt, verscheucht den Roboter vom Kreuz weg', () => {
    const { logic, me, robot } = game();
    Object.assign(me, { x: -0.3, y: R.shelves[2] });
    expect(wait(logic, 0.4)).toEqual([]);
    expect(wait(logic, 0.4)).toContainEqual({ type: 'dash', robot });
    wait(logic, R.dashS);
    expect(robot.x).toBeGreaterThan(1);
  });

  it('nur zwei Bälle in der Hand, dann heißt es warten', () => {
    const { logic, me } = game();
    expect(logic.throwBall(1)?.type).toBe('throw');
    expect(logic.throwBall(1)?.type).toBe('throw');
    expect(logic.throwBall(1)?.type).toBe('empty');
    wait(logic, R.ballS + 0.1);
    expect(me.balls).toBe(1);
  });

  it('wer zuerst das Ziel hat, beendet das Spiel', () => {
    const { logic } = game();
    logic.board.add(2, R.goal);
    expect(logic.finished).toBe(true);
  });
});
