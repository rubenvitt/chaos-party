import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { FLOSS_RULES as R, FlossLogic } from './logic.ts';

const STEP = 1 / 60;

function game(count: 2 | 4 = 2) {
  const slots = ([1, 2, 3, 4] as const).slice(0, count);
  const logic = new FlossLogic(slots, createMinigameRng(6), 35_000);
  const [who, other] = logic.rafters;
  if (!who || !other) throw new Error('Spieler fehlen');
  return { logic, who, other };
}

function run(logic: FlossLogic, seconds: number) {
  const events = [];
  for (let i = 0; i < seconds * 60; i++) events.push(...logic.step(STEP));
  return events;
}

describe('Wackelfloß', () => {
  it('neigt sich dorthin, wo alle stehen', () => {
    const { logic, who, other } = game();
    for (let i = 0; i < 40; i++) {
      Object.assign(who, { x: 3, z: 0 });
      Object.assign(other, { x: 3, z: 1 });
      logic.step(STEP);
    }
    expect(logic.tilt.x).toBeGreaterThan(0.3);
  });

  it('wer sich festkrallt, übersteht den Baumstamm und bekommt dafür Punkte', () => {
    const { logic, who, other } = game();
    logic.fish.length = 0;
    logic.log = { serial: 1, from: { x: -1, z: 0 }, hitAt: 0.05 };
    logic.grip(1, true);
    Object.assign(other, { x: R.halfX - 0.3, z: 0 });
    const x = who.x;
    const events = run(logic, 0.6);
    expect(events).toContainEqual({ type: 'ram', from: { x: -1, z: 0 }, held: [who] });
    expect(who.x).toBe(x);
    expect(logic.board.get(1)).toBe(R.ridePoints);
    expect(events).toContainEqual({ type: 'fall', who: other });
  });

  it('festgekrallt fängt man keinen Fisch, frei schon', () => {
    const { logic, who } = game();
    logic.fish.push({ id: 900, bornAt: 0, x: who.x, z: who.z });
    logic.grip(1, true);
    logic.step(STEP);
    expect(logic.fish).toHaveLength(1);
    logic.grip(1, false);
    logic.step(STEP);
    expect(logic.board.get(1)).toBe(1);
  });

  it('der Griff löst sich von allein und braucht dann eine Pause', () => {
    const { logic, who } = game();
    logic.grip(1, true);
    run(logic, R.gripS + 0.1);
    expect(who.gripAt).toBeNull();
    logic.grip(1, true);
    expect(who.gripAt).toBeNull();
  });

  it('wer jemanden ins Wasser schubst, bekommt Punkte; der andere kommt zurück', () => {
    const { logic, who, other } = game();
    logic.board.set(2, 5);
    Object.assign(who, { x: R.halfX - 1, z: 0 });
    Object.assign(other, { x: R.halfX - 0.2, z: 0 });
    logic.setStick(1, 1, 0);
    logic.fish.length = 0;
    const events = run(logic, 0.15);
    logic.setStick(1, 0, 0);
    events.push(...run(logic, 0.1));
    expect(events).toContainEqual({ type: 'fall', who: other });
    expect(logic.board.get(2)).toBe(5 - R.fallPoints);
    expect(logic.board.get(1)).toBeGreaterThanOrEqual(R.pushPoints);
    expect(run(logic, R.outS)).toContainEqual({ type: 'back', who: other });
  });
});
