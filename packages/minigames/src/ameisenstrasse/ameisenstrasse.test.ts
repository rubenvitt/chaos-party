import { polar } from '@chaos-party/minigame-kit';
import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { AMEISEN_RULES as R, AmeisenLogic, type AmeisenEvent } from './logic.ts';

const STEP = 1 / 60;

function game() {
  const logic = new AmeisenLogic([1, 2], createMinigameRng(7), 60_000);
  const me = logic.walker(1);
  const other = logic.walker(2);
  if (!me || !other) throw new Error('Spieler fehlt');
  return { logic, me, other };
}
function run(logic: AmeisenLogic, seconds: number): AmeisenEvent[] {
  return Array.from({ length: Math.round(seconds / STEP) }, () => logic.step(STEP)).flat();
}

describe('Ameisenstraße', () => {
  /** Setzt den ersten Platz auf eine Ameise ohne oder mit Beere. */
  function meet(berry: boolean, along: 1 | -1) {
    const { logic, me } = game();
    const ant = logic.ants.find((one) => one.berry === berry && one.road === 1);
    if (!ant) throw new Error('Ameise fehlt');
    Object.assign(me, polar(ant.angle, ant.radius));
    const dir = logic.dirOf(ant);
    logic.steer(1, dir.x * along, dir.z * along);
    return { logic, me, ant };
  }

  it('nimmt nur mit, wer in ihre Richtung läuft, und lässt seitlich absteigen', () => {
    expect(run(meet(false, -1).logic, 0.05)).toEqual([]);
    const { logic, me, ant } = meet(false, 1);
    expect(logic.step(STEP)).toContainEqual({ type: 'mount', slot: 1 });
    const out = polar(ant.angle, 1);
    logic.steer(1, out.x, out.z);
    expect(run(logic, 0.2)).toContainEqual({ type: 'off', slot: 1 });
    expect(me.ant).toBeNull();
  });

  it('eine Ameise mit Beere bringt einen in den Bau', () => {
    const { logic, me } = meet(true, 1);
    expect(logic.step(STEP)).toContainEqual({ type: 'berry', slot: 1 });
    expect(run(logic, 1.3)).toContainEqual({ type: 'nest', slot: 1 });
    logic.steer(1, 1, 0);
    run(logic, 1);
    expect(me.x).toBe(0);
  });

  it('das nächste Fähnchen zählt nur in der eigenen Reihenfolge', () => {
    const { logic, me } = game();
    const later = logic.flagFor(me, 1);
    Object.assign(me, later, { freeAt: 99 });
    logic.step(STEP);
    expect(me.distance).toBe(0);
    Object.assign(me, logic.flagFor(me));
    logic.step(STEP);
    expect(me.distance).toBe(1);
  });

  it('alle laufen denselben Weg, nur um die Mitte gedreht', () => {
    const { logic, me, other } = game();
    for (let skip = 0; skip < R.flags; skip++) {
      const [a, b] = [logic.flagFor(me, skip), logic.flagFor(other, skip)];
      expect(a?.x).toBeCloseTo(-(b?.x ?? 0));
      expect(a?.z).toBeCloseTo(-(b?.z ?? 0));
    }
  });
});
