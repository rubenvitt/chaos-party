import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { RODEO_RULES as R, RodeoLogic } from './logic.ts';

const STEP = 1 / 60;

function game(count: 2 | 4 = 2) {
  const slots = ([1, 2, 3, 4] as const).slice(0, count);
  const logic = new RodeoLogic(slots, createMinigameRng(6), 40_000);
  const [who, other] = logic.riders;
  if (!who || !other) throw new Error('Spieler fehlen');
  return { logic, who, other };
}

function run(logic: RodeoLogic, seconds: number) {
  const events = [];
  for (let i = 0; i < seconds * 60; i++) events.push(...logic.step(STEP));
  return events;
}

describe('Melonen-Rodeo', () => {
  it('jede Sekunde auf der Melone zählt, zu Fuß nicht', () => {
    const { logic, other } = game();
    other.cracks = null;
    run(logic, 3.05);
    expect([logic.board.get(1), logic.board.get(2)]).toEqual([3, 0]);
  });

  it('wer schneller hineinrollt, macht einen Riss; beim dritten platzt die Melone', () => {
    const { logic, who, other } = game();
    for (let n = 1; n <= R.cracks; n++) {
      Object.assign(who, { x: 0, z: 0, vx: 5, vz: 0 });
      Object.assign(other, { x: 1.4, z: 0, vx: 0, vz: 0, safeUntil: 0 });
      const type = n < R.cracks ? 'crack' : 'burst';
      expect(logic.step(STEP)).toContainEqual({ type, by: who, who: other });
    }
    expect(other.cracks).toBeNull();
    expect(logic.board.get(1)).toBe(R.crackPoints * (R.cracks - 1) + R.burstPoints);
  });

  it('zu Fuß steht man fest und kann Melonen eintreten', () => {
    const { logic, who, other } = game();
    Object.assign(who, { x: 0, z: 0, cracks: null });
    Object.assign(other, { x: 1.4, z: 0, vx: -5, vz: 0 });
    logic.step(STEP);
    expect([who.x, who.cracks]).toEqual([0, null]);
    expect(logic.act(1)).toEqual({ type: 'kick', who });
    expect(logic.step(STEP)).toContainEqual({ type: 'crack', who: other, by: who });
  });

  it('am reifen Beet steigt man wieder auf, danach muss dort erst eine nachwachsen', () => {
    const { logic, who } = game();
    const [patch] = logic.patches;
    if (!patch) throw new Error('Beet fehlt');
    Object.assign(who, { x: patch.x, z: patch.z, cracks: null });
    expect(logic.act(1)).toEqual({ type: 'mount', who });
    expect(who.cracks).toBe(0);
    expect(patch.ripeAt).toBeGreaterThan(logic.clock.time);
  });
});
