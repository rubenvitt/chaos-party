import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { PILLOW_RULES as R, PillowLogic } from './logic.ts';

const STEP = 1 / 60;
// Ohne Aufstellung spielen 1 und 4 gegen 2 und 3.
const make = (seed = 3) => new PillowLogic([1, 2, 3, 4], createMinigameRng(seed), 45_000);
function run(logic: PillowLogic, seconds: number) {
  return Array.from({ length: Math.round(seconds * 60) }, () => logic.step(STEP)).flat();
}

/** Person 1 mit dem Kissen vor den Füßen an einen Punkt stellen. */
function at(logic: PillowLogic, x: number) {
  const me = logic.kicker(1);
  if (!me) throw new Error('Person 1 fehlt');
  Object.assign(me, { x, z: 0 });
  Object.assign(logic.pillow, { x: x + 1.2, z: 0 });
  return me;
}

describe('Kissen-Fußball', () => {
  it('ein Schuss ins Tor der anderen zählt für die eigene Seite', () => {
    const logic = make();
    at(logic, 3);
    for (const slot of [2, 3] as const) Object.assign(logic.kicker(slot) ?? {}, { x: 0, z: 3 });
    expect(logic.press(1)?.type).toBe('kick');
    expect(run(logic, 1).map(({ type }) => type)).toContain('goal');
    expect(logic.board.get(1)).toBe(R.goal[2]);
  });

  it('im eigenen Torraum hält A das Kissen fest, loslassen wirft es weg', () => {
    const logic = make();
    const me = at(logic, -5.6);
    expect(logic.press(1)?.type).toBe('save');
    expect(logic.pillow.keeper).toBe(1);
    logic.setStick(1, 0, 0);
    run(logic, 0.5);
    expect(logic.release(1)).toEqual({ type: 'toss', who: me });
    expect(Math.hypot(logic.pillow.vx, logic.pillow.vz)).toBeGreaterThan(R.kick[0]);
  });

  it('nur eine echte Parade gibt einen Punkt', () => {
    const slow = make();
    at(slow, -5.6);
    slow.press(1);
    expect(slow.sides).toEqual([0, 0]);
    const fast = make();
    at(fast, -5.6);
    fast.pillow.vx = -R.saveSpeed - 1;
    fast.press(1);
    expect(fast.sides).toEqual([R.save[2], 0]);
  });

  it('zu lange festgehalten ist das Kissen leer, das hilft den anderen', () => {
    const logic = make();
    at(logic, -5.6);
    logic.press(1);
    expect(run(logic, 1 / R.holdLoss + 0.1).map(({ type }) => type)).toContain('burst');
    expect(logic.sides).toEqual([0, R.burst]);
    run(logic, R.restS + 0.1);
    expect(logic.pillow.feathers).toBe(1);
  });
});
