import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { UHR_RULES as R, UhrLogic } from './logic.ts';

const STEP = 1 / 60;

function game(count: 2 | 4 = 2) {
  const slots = ([1, 2, 3, 4] as const).slice(0, count);
  const logic = new UhrLogic(slots, createMinigameRng(6), 35_000);
  const [who, other] = logic.dancers;
  if (!who || !other) throw new Error('Spieler fehlen');
  return { logic, who, other };
}

function run(logic: UhrLogic, seconds: number) {
  const events = [];
  for (let i = 0; i < seconds * 60; i++) events.push(...logic.step(STEP));
  return events;
}

describe('Spieluhr-Tanzfläche', () => {
  it('das Rampenlicht zahlt nur der Person, die am nächsten dran ist', () => {
    const { logic, who, other } = game();
    for (let i = 0; i < R.payS * 60 + 1; i++) {
      Object.assign(who, logic.light);
      Object.assign(other, { x: logic.light.x * 0.6, z: logic.light.z * 0.6 });
      logic.step(STEP);
    }
    expect([logic.board.get(1), logic.board.get(2)]).toEqual([1, 0]);
  });

  it('stockt die Musik, schleudert der Ruck außen Stehende hinunter, innen nicht', () => {
    const { logic, who, other } = game();
    logic.board.set(1, 9);
    const events = [];
    while (logic.stalls === 0 || logic.phase !== 'play') {
      if (logic.phase !== 'jerk') {
        Object.assign(who, { x: R.radius - 0.4, z: 0 });
        Object.assign(other, { x: -1.2, z: 0 });
      }
      events.push(...logic.step(STEP));
    }
    events.push(...run(logic, 0.6));
    expect(events.map(({ type }) => type)).toEqual(expect.arrayContaining(['stall', 'jerk']));
    expect(events).toContainEqual({ type: 'fall', who });
    expect(events).not.toContainEqual({ type: 'fall', who: other });
  });

  it('Rempler über die Kante bringen Punkte, der Sturz kostet', () => {
    const { logic, who, other } = game();
    logic.board.set(2, 5);
    Object.assign(who, { x: 3, z: 0, heading: Math.PI / 2 });
    Object.assign(other, { x: 4, z: 0 });
    logic.setStick(1, 1, 0);
    expect(logic.dash(1)).toEqual({ type: 'dash', who });
    const events = run(logic, 0.4);
    expect(events).toContainEqual({ type: 'ram', by: who, who: other });
    expect(events).toContainEqual({ type: 'fall', who: other });
    expect(logic.board.get(2)).toBe(5 - R.fallPoints);
    expect(logic.board.get(1)).toBeGreaterThanOrEqual(R.outPoints);
  });

  it('nach dem Sturz kommt man geschützt zurück und fällt nicht gleich wieder', () => {
    const { logic, who, other } = game();
    Object.assign(who, { x: R.radius + 1, z: 0 });
    Object.assign(other, { x: -2, z: 0 });
    const events = run(logic, R.outS + 0.3);
    const falls = events.filter((event) => event.type === 'fall' && event.who === who);
    expect(falls).toHaveLength(1);
    expect(events).toContainEqual({ type: 'back', who });
  });
});
