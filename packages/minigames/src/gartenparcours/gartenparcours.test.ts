import { polar } from '@chaos-party/minigame-kit';
import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { GARTEN_RULES as R, GartenLogic, type GartenEvent } from './logic.ts';

const STEP = 1 / 60;

function game() {
  const logic = new GartenLogic([1, 2], createMinigameRng(7), 60_000);
  const me = logic.runner(1);
  const other = logic.runner(2);
  if (!me || !other) throw new Error('Spieler fehlt');
  return { logic, me, other };
}
function run(logic: GartenLogic, seconds: number): GartenEvent[] {
  return Array.from({ length: Math.round(seconds / STEP) }, () => logic.step(STEP)).flat();
}

describe('Gartenparcours', () => {
  /** Stellt den ersten Platz kurz vor einen Winkel und lässt ihn vorwärts laufen. */
  function before(angle: number, gap = 0.12) {
    const all = game();
    all.logic.rakes.length = 0;
    Object.assign(all.me, polar(angle - gap, 6), { angle: angle - gap });
    all.logic.steer(1, -Math.sin(angle), Math.cos(angle));
    return all;
  }

  it('nur gegen den Uhrzeigersinn geht es voran', () => {
    const { logic, me } = before(1.5);
    const start = me.angle;
    run(logic, 0.3);
    expect(me.angle).toBeGreaterThan(start);
    logic.steer(1, Math.sin(1.5), -Math.cos(1.5));
    run(logic, 0.6);
    expect(me.angle).toBeLessThan(start);
  });

  it('über Schlauch und Hecke muss man springen', () => {
    const walked = (angle: number) => run(before(angle).logic, 0.4).map(({ type }) => type);
    expect(walked(R.hose.angle)).toContain('trip');
    expect(walked(R.hedge.angle)).toContain('bonk');
    const { logic, me } = before(R.hedge.angle);
    logic.hop(1);
    expect(run(logic, 0.6)).toEqual([]);
    expect(me.angle).toBeGreaterThan(R.hedge.angle);
  });

  it('im Beet und in der Luft kommt man langsamer voran', () => {
    const gained = (angle: number, hops: boolean) => {
      const { logic, me } = before(angle, 0);
      if (hops) logic.hop(1);
      run(logic, 0.1);
      return me.angle - angle;
    };
    const plain = gained(1.5, false);
    expect(gained(R.mud.from + 0.05, false)).toBeCloseTo(plain * R.mudFactor);
    expect(gained(1.5, true)).toBeCloseTo(plain * R.airFactor);
  });

  it('der Rechen haut zu und landet danach woanders', () => {
    const { logic, me } = before(1.5);
    const rake = { id: 0, x: me.x, z: me.z, hitAt: -9, liveAt: 0 };
    logic.rakes.push(rake);
    const [x, z] = [me.x, me.z];
    expect(logic.step(STEP).map(({ type }) => type)).toContain('rake');
    expect(Math.hypot(rake.x - x, rake.z - z)).toBeGreaterThan(1);
  });
});
