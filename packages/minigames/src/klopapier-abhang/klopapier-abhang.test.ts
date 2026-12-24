import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { KLO_RULES as R, KloLogic, type KloEvent } from './logic.ts';

const STEP = 1 / 60;

function game() {
  const logic = new KloLogic([1, 2], createMinigameRng(7), 60_000);
  const me = logic.roll(1);
  const other = logic.roll(2);
  if (!me || !other) throw new Error('Spieler fehlt');
  return { logic, me, other };
}
function run(logic: KloLogic, seconds: number): KloEvent[] {
  return Array.from({ length: Math.round(seconds / STEP) }, () => logic.step(STEP)).flat();
}

describe('Klopapier-Abhang', () => {
  /** Beide rollen los, ohne Hindernisse. */
  function rolling() {
    const all = game();
    all.logic.bumps.length = 0;
    all.logic.steer(1, 0, -1);
    all.logic.steer(2, 0, -1);
    return all;
  }

  it('liegt am Start, bis jemand den Stick anstupst', () => {
    const { logic, me, other } = game();
    logic.steer(1, 0, -1);
    run(logic, 1);
    expect(me.distance).toBeGreaterThan(3);
    expect(other.distance).toBe(0);
  });

  it('das Papier geht zur Neige, die Rolle wird dünner und schneller', () => {
    const { logic, me } = rolling();
    run(logic, 1);
    const [thick, slow] = [logic.radiusOf(me), me.speed];
    run(logic, 4);
    expect(logic.radiusOf(me)).toBeLessThan(thick);
    expect(me.speed).toBeGreaterThan(slow);
    expect(run(logic, 6)).toContainEqual({ type: 'empty', slot: 1 });
    run(logic, 1.5);
    expect(me.speed).toBeCloseTo(R.speed.empty, 0);
  });

  it('fremdes Papier lässt sich aufwickeln', () => {
    const { logic, me, other } = rolling();
    Object.assign(other, { x: me.x, distance: 6 });
    run(logic, 1.5);
    const before = me.paper;
    expect(me.winding).toBe(true);
    run(logic, 1);
    expect(me.paper).toBeGreaterThanOrEqual(before);
  });

  it('dicke Rollen walzen Kiesel platt, dünne stolpern, Stümpfe halten alle auf', () => {
    const over = (paper: number, stump: boolean) => {
      const { logic, me } = rolling();
      Object.assign(me, { paper, speed: 8 });
      logic.bumps.push({ id: 0, x: me.x, at: 1, stump, flat: false });
      return run(logic, 0.3).flatMap((event) => (event.slot === 1 ? [event.type] : []));
    };
    expect(over(1, false)).toContain('flatten');
    expect(over(0.2, false)).toContain('trip');
    expect(over(1, true)).toContain('crash');
  });
});
