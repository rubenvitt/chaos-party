import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { distance } from './bot.ts';
import { KERN_RULES as R, KernLogic, swingDeg, type KernEvent } from './logic.ts';

const STEP = 1 / 60;

/** Windstille, keine Spatzen im Weg. */
function game() {
  const logic = new KernLogic([1, 2], createMinigameRng(3), 48_000);
  const me = logic.spitter(1);
  if (!me) throw new Error('Platz fehlt');
  logic.wind = 0;
  for (const bird of logic.sparrows) bird.h = 50;
  return { logic, me };
}
function wait(logic: KernLogic, seconds: number): KernEvent[] {
  const events: KernEvent[] = [];
  for (let n = 0; n < Math.round(seconds / STEP); n++) events.push(...logic.step(STEP));
  return events;
}
function spit(logic: KernLogic, charge: number, swing: number): KernEvent[] {
  logic.press(1);
  wait(logic, charge);
  logic.release(1);
  wait(logic, swing);
  logic.press(1);
  return wait(logic, 3);
}

describe('Kirschkern-Spucken', () => {
  it('volle Backen spucken weiter als halbe, gezählt werden Meter', () => {
    const quarter = R.swingS / 4;
    const { logic, me } = game();
    const far = spit(logic, 0.9, quarter).find(({ type }) => type === 'land')?.d ?? 0;
    const near = spit(logic, 0.4, quarter).find(({ type }) => type === 'land')?.d ?? 0;
    expect(far).toBeGreaterThan(near + 4);
    expect(logic.board.get(1)).toBe(Math.round(far) + Math.round(near));
    expect(me.pits).toBe(R.pits - 2);
  });

  it('wer zu lange aufbläst, verschluckt den Kern', () => {
    const { logic, me } = game();
    logic.press(1);
    expect(wait(logic, R.chargeS + R.burstS + 0.1)).toContainEqual({ type: 'gulp', slot: 1 });
    expect(me.phase).toBe('verschluckt');
    expect(me.pits).toBe(R.pits - 1);
  });

  it('ein Spatz schnappt den Kern, dann zählt nur die halbe Strecke', () => {
    const { logic } = game();
    const [bird] = logic.sparrows;
    logic.press(1);
    wait(logic, 0.8);
    logic.release(1);
    logic.press(1);
    wait(logic, 0.5);
    const [pit] = logic.pits;
    Object.assign(bird ?? {}, { d: pit?.d, h: pit?.h });
    const snap = wait(logic, 0.1).find(({ type }) => type === 'snap');
    expect(snap).toBeDefined();
    expect(logic.board.get(1)).toBe(Math.round((snap?.d ?? 0) / 2));
  });

  it('Gegenwind belohnt flache, Rückenwind steile Würfe', () => {
    const { logic } = game();
    const best = (wind: number) => {
      logic.wind = wind;
      const degs = Array.from({ length: 71 }, (_, n) => R.minDeg + n);
      const far = (deg: number) => distance(logic, 1, deg, false);
      return degs.reduce((top, deg) => (far(deg) > far(top) ? deg : top));
    };
    expect(best(-R.wind)).toBeLessThan(best(R.wind));
    expect(swingDeg(0)).toBeCloseTo(R.minDeg);
    expect(swingDeg(R.swingS / 2)).toBeCloseTo(R.maxDeg);
  });

  it('sind alle Kerne weg, endet das Spiel früher', () => {
    const { logic } = game();
    for (const who of logic.spitters) who.pits = 1;
    for (const slot of [1, 2] as const) logic.press(slot);
    wait(logic, R.chargeS + R.burstS + R.gulpS + 0.2);
    expect(logic.finished).toBe(true);
  });
});
