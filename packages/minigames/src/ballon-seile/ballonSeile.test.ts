import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { ROPE_RULES as R, RopeLogic } from './logic.ts';

const STEP = 1 / 60;
const make = (seed = 3) => new RopeLogic([1, 2, 3, 4], createMinigameRng(seed), 45_000);

function run(logic: RopeLogic, seconds: number) {
  return Array.from({ length: Math.round(seconds * 60) }, () => logic.step(STEP)).flat();
}

function rope(logic: RopeLogic, slot: 1 | 2 | 3 | 4) {
  const found = logic.rope(slot);
  if (!found) throw new Error('Seil fehlt');
  return found;
}

describe('Ballon am Seil', () => {
  it('Halten zieht den Ballon zu einem hin, auch ein kurzer Tipp', () => {
    const logic = make();
    logic.hold(1, true);
    logic.hold(1, false);
    run(logic, 0.3);
    const { angle } = rope(logic, 1);
    expect(logic.balloon.x * Math.cos(angle) + logic.balloon.z * Math.sin(angle)).not.toBe(0);
    const { x, z } = rope(logic, 1);
    expect(Math.hypot(x - logic.balloon.x, z - logic.balloon.z)).toBeLessThan(R.radius);
  });

  it('nur über dem Kreis zählt die Zeit für alle', () => {
    const logic = make();
    run(logic, 0.5);
    expect(logic.shared).toBeCloseTo(0.5, 1);
    Object.assign(logic.balloon, { x: 3, z: 0, vx: 0, vz: 0 });
    const before = logic.shared;
    run(logic, 0.1);
    expect(logic.shared).toBe(before);
  });

  it('wer zu lange zieht, rutscht durch und verliert Punkte', () => {
    const logic = make();
    logic.board.add(1, 10);
    logic.hold(1, true);
    const slip = run(logic, R.gripS + 0.1).filter(({ type }) => type === 'slip');
    expect(slip).toHaveLength(1);
    expect(logic.board.get(1)).toBeLessThanOrEqual(10 - R.slipCost + R.star);
    expect(logic.pulls(rope(logic, 1))).toBe(false);
  });

  it('das Zeichen gehört nur der Person davor', () => {
    const logic = make();
    const at = { x: logic.balloon.x, z: logic.balloon.z };
    logic.stars.push({ id: 50, slot: 3, ...at, until: 9 });
    expect(logic.step(STEP).map(({ type }) => type)).toContain('star');
    expect([logic.board.get(3), logic.board.get(1)]).toEqual([R.star, 0]);
  });

  it('wer einen Ausreißer zurückholt, bekommt Punkte, sobald er wieder über dem Kreis ist', () => {
    const logic = make();
    const { angle } = rope(logic, 1);
    const far = { x: -Math.cos(angle) * 2, z: -Math.sin(angle) * 2 };
    Object.assign(logic.balloon, { ...far, vx: 0, vz: 0 });
    const opposite = logic.ropes.find(({ x, z }) => x * far.x + z * far.z < -1 * R.radius);
    expect(opposite?.slot).toBe(1);
    logic.hold(1, true);
    expect(run(logic, 0.2).some(({ type }) => type === 'rescue')).toBe(false);
    const back = run(logic, 1).filter(({ type }) => type === 'rescue');
    expect(back).toHaveLength(1);
    expect(logic.board.get(1)).toBeGreaterThanOrEqual(R.rescue);
  });

  it('zu viel Schwung kippt den Korb und kostet die Gruppe Zeit', () => {
    const logic = make();
    run(logic, 4);
    const before = logic.shared;
    logic.balloon.vx = R.tipSpeed * 1.5;
    expect(logic.step(STEP)).toContainEqual({ type: 'tip' });
    expect(logic.shared).toBeCloseTo(Math.max(0, before - R.tipCost), 1);
  });
});
