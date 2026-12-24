import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { GEBISS_RULES as R, GebissLogic } from './logic.ts';

const STEP = 1 / 60;

/** Bürste von Platz 1 steht auf Zahn 2; nur er ist schmutzig. */
function game(dirt = 1) {
  const logic = new GebissLogic([1, 2], createMinigameRng(2), 40_000);
  const [me, tooth] = [logic.brush(1), logic.teeth[2]];
  if (!me || !tooth) throw new Error('Platz fehlt');
  for (const other of logic.teeth) other.dirt = 0;
  tooth.dirt = dirt;
  me.x = tooth.x;
  me.z = tooth.z;
  return { logic, me, tooth };
}
/** Rubbelt hin und her (alle 0,1 s andere Richtung). */
function scrub(logic: GebissLogic, seconds: number) {
  const until = logic.clock.time + seconds;
  while (logic.clock.time < until - 1e-9) {
    logic.setStick(1, Math.floor(logic.clock.time * 10) % 2 ? 1 : -1, 0);
    logic.step(STEP);
  }
}

describe('Zähneputz-Wette', () => {
  it('nur Bewegung putzt: Stillstehen bringt nichts, Rubbeln Punkte', () => {
    const still = game();
    for (let n = 0; n < 60; n++) still.logic.step(STEP);
    expect(still.tooth.dirt).toBe(1);
    const busy = game();
    scrub(busy.logic, 1);
    expect(busy.tooth.dirt).toBeLessThan(0.5);
    expect(busy.logic.board.get(1)).toBeGreaterThanOrEqual(2);
  });

  it('auch kleine Kreise mit dem Stick bleiben auf dem Zahn und putzen', () => {
    const { logic, me, tooth } = game();
    for (let n = 0; n < 60; n++) {
      const angle = (n / 60) * 2 * Math.PI * 2;
      logic.setStick(1, Math.sin(angle), Math.cos(angle));
      logic.step(STEP);
    }
    expect(Math.hypot(me.x - tooth.x, me.z - tooth.z)).toBeLessThan(R.reach * 1.5);
    expect(tooth.dirt).toBeLessThan(0.6);
  });

  it('der letzte Rest macht den Zahn blitzblank und gibt extra', () => {
    const { logic, tooth } = game(0.1);
    scrub(logic, 0.5);
    expect(tooth.dirt).toBe(0);
    expect(logic.board.get(1)).toBe(R.shinePoints);
  });

  it('Monster verdrecken saubere Zähne, bis eine Bürste sie wegstupst', () => {
    const { logic, me, tooth } = game(0);
    const now = logic.clock.time;
    const monster = { id: 0, tooth: 2, from: 3, landAt: now, leaveAt: now + 9, awayUntil: 0 };
    logic.monsters.push(monster);
    me.x = 0;
    me.z = 0;
    for (let n = 0; n < 60; n++) logic.step(STEP);
    expect(tooth.dirt).toBeCloseTo(R.soilPerS, 1);
    me.x = tooth.x;
    me.z = tooth.z;
    logic.setStick(1, 1, 0);
    expect(logic.step(STEP)).toContainEqual({ type: 'kick', slot: 1, at: tooth });
    expect(logic.seated()).toEqual([]);
    expect(logic.board.get(1)).toBe(R.kickPoints);
  });
});
