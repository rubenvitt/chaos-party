import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { SCHNECKEN_RULES as R, SchneckenLogic, type SchneckenEvent } from './logic.ts';

const STEP = 1 / 60;

function game() {
  const logic = new SchneckenLogic([1, 2], createMinigameRng(7), 60_000);
  const me = logic.snail(1);
  const other = logic.snail(2);
  if (!me || !other) throw new Error('Spieler fehlt');
  return { logic, me, other };
}
function run(logic: SchneckenLogic, seconds: number): SchneckenEvent[] {
  return Array.from({ length: Math.round(seconds / STEP) }, () => logic.step(STEP)).flat();
}

describe('Schneckenrennen', () => {
  const bird = (at: number, feint = false) => ({ id: 99, slot: 1 as const, from: 0, at, feint });
  it('kriecht nur mit A und braucht einen Moment bis zum vollen Tempo', () => {
    const { logic, me, other } = game();
    logic.crawl(1, true);
    run(logic, 0.4);
    expect(me.pace).toBeCloseTo(0.4 / R.rampS, 1);
    run(logic, 0.6);
    expect(me.pace).toBeCloseTo(1);
    expect(other.distance).toBe(0);
  });

  it('knapp eingezogen kullert man weit, früh eingezogen nur ein Stück', () => {
    const rolled = (hideAt: number) => {
      const { logic, me } = game();
      logic.birds = [bird(1.5)];
      run(logic, hideAt);
      logic.hide(1, true);
      run(logic, 1.6 - hideAt);
      return me.rolling + me.distance;
    };
    expect(rolled(1.3)).toBeCloseTo(R.roll.late, 1);
    expect(rolled(0.1)).toBeCloseTo(R.roll.early, 1);
  });

  it('draußen erwischt einen der Vogel: ein Stück zurück und kurz benommen', () => {
    const { logic, me } = game();
    me.distance = 10;
    logic.birds = [bird(0.5)];
    expect(run(logic, 0.6)).toContainEqual({ type: 'peck', slot: 1 });
    expect(me.distance).toBe(10 - R.peck.back);
    logic.crawl(1, true);
    run(logic, R.peck.stunS - 0.2);
    expect(me.distance).toBe(10 - R.peck.back);
  });

  it('bei einer Finte dreht der Vogel vorher ab', () => {
    const { logic, me } = game();
    logic.birds = [bird(1, true)];
    expect(run(logic, 1)).toContainEqual({ type: 'feint', slot: 1 });
    expect(me.stunUntil).toBe(0);
  });
});
