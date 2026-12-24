import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { FASS_RULES as R, FassLogic, type FassEvent } from './logic.ts';

const STEP = 1 / 60;

function game(change: object = {}) {
  const logic = new FassLogic([1, 2], createMinigameRng(7), 60_000);
  const me = logic.rider(1);
  const other = logic.rider(2);
  if (!me || !other) throw new Error('Spieler fehlt');
  Object.assign(me, { resting: false, gap: 90, ...change });
  return { logic, me, other };
}
function run(logic: FassLogic, seconds: number): FassEvent[] {
  return Array.from({ length: Math.round(seconds / STEP) }, () => logic.step(STEP)).flat();
}

describe('Fassläufer', () => {
  it('die Tonne liegt still, bis man sich abstößt', () => {
    const { logic, other } = game();
    run(logic, 1);
    expect(other.distance).toBe(0);
    logic.press(2);
    run(logic, 1);
    expect(other.distance).toBeGreaterThan(3);
  });

  it('wird von allein schneller, bis man herunterfällt', () => {
    const { logic } = game();
    const untilSlip = (R.slipAt - R.start) / R.pull;
    expect(run(logic, untilSlip - 0.1)).toEqual([]);
    expect(run(logic, 0.2)).toContainEqual({ type: 'slip', slot: 1 });
    expect(run(logic, R.wetS + 0.05)).toContainEqual({ type: 'back', slot: 1 });
  });

  it('jeder Schritt bremst, aber nie bis zum Stand', () => {
    const { logic, me } = game({ speed: 6 });
    logic.press(1);
    expect(me.speed).toBeCloseTo(6 - R.step);
    for (let n = 0; n < 9; n++) logic.press(1);
    expect(me.speed).toBe(R.slow);
  });

  it('erst in Reichweite wird aus dem Schritt ein Sprung, zu spät kracht es', () => {
    expect(game({ gap: R.reach + 0.1 }).logic.press(1)?.type).toBe('step');
    expect(game({ gap: R.reach }).logic.press(1)?.type).toBe('hop');
    const { logic } = game({ gap: R.crash + 0.05 });
    expect(run(logic, 0.1)).toContainEqual({ type: 'crash', slot: 1 });
  });

  it('knapp gesprungen behält man mehr Schwung als weit gesprungen', () => {
    const landed = (gap: number) => {
      const { logic, me } = game({ gap });
      logic.press(1);
      const events = run(logic, R.airS + STEP);
      expect(events.map(({ type }) => type)).toContain('land');
      expect(me.barrel).toBe(1);
      return me.speed;
    };
    expect(landed(R.tight)).toBeGreaterThan(landed(R.reach) + 1);
  });
});
