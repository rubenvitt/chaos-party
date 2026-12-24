import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { AUFZIEH_RULES as R, AufziehLogic, type AufziehEvent } from './logic.ts';

const STEP = 1 / 60;

function game() {
  const logic = new AufziehLogic([1, 2], createMinigameRng(7), 60_000);
  const me = logic.toy(1);
  const other = logic.toy(2);
  if (!me || !other) throw new Error('Spieler fehlt');
  return { logic, me, other };
}
function run(logic: AufziehLogic, seconds: number): AufziehEvent[] {
  return Array.from({ length: Math.round(seconds / STEP) }, () => logic.step(STEP)).flat();
}

describe('Aufzieh-Wettlauf', () => {
  it('mehr Feder heißt schneller und weiter', () => {
    const after = (spring: number) => {
      const { logic, me } = game();
      logic.hills.length = 0;
      Object.assign(me, { spring });
      logic.release(1);
      run(logic, 8);
      return me.distance;
    };
    expect(after(0.9)).toBeGreaterThan(after(0.4) * 1.8);
  });

  it('erst rappelt die Feder, dann bricht sie', () => {
    const { logic, me } = game();
    logic.wind(1, true);
    const types = run(logic, R.breaks[1] / R.wind + 0.1).map(({ type }) => type);
    expect(types.slice(0, 2)).toEqual(['rattle', 'break']);
    expect(me.phase).toBe('kaputt');
    expect(logic.release(1)).toBeNull();
  });

  it('am Hang ohne Feder rollt das Tier zurück ins Tal', () => {
    const { logic, me } = game();
    const hill = logic.hills[0];
    if (!hill) throw new Error('Hügel fehlt');
    Object.assign(me, { distance: hill.from + 0.5, spring: 0.05 });
    logic.release(1);
    expect(run(logic, 0.5)).toContainEqual({ type: 'back', slot: 1 });
    run(logic, 1);
    expect(me.phase).toBe('steht');
    expect(me.distance).toBeLessThanOrEqual(hill.from);
  });

  it('A bremst erst nach der Schonfrist und hebt einen Rest der Feder auf', () => {
    const { logic, me } = game();
    logic.hills.length = 0;
    me.spring = 1;
    logic.release(1);
    expect(logic.release(1)).toBeNull();
    run(logic, R.graceS + 0.05);
    const left = me.spring;
    expect(logic.release(1)).toEqual({ type: 'stop', slot: 1 });
    expect(me.spring).toBeCloseTo(left * R.keep);
  });

  it('B darf man schon im Lauf halten, aufgezogen wird im Stand', () => {
    const { logic, me } = game();
    logic.hills.length = 0;
    me.spring = 0.1;
    logic.release(1);
    expect(logic.wind(1, true)).toBeNull();
    expect(run(logic, 1)).toContainEqual({ type: 'wind', slot: 1 });
    expect(me.phase).toBe('zieht');
  });
});
