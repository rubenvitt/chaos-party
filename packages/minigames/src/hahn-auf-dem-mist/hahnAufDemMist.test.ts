import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { ROOSTER_RULES as R, RoosterLogic, type Climber } from './logic.ts';

const STEP = 1 / 60;
const make = () => new RoosterLogic([1, 2, 3, 4], createMinigameRng(3), 45_000, 1);
function climbers(logic: RoosterLogic): [Climber, Climber, Climber] {
  const [a, b, c] = logic.climbers;
  if (!a || !b || !c) throw new Error('drei Kletternde erwartet');
  return [a, b, c];
}
function run(logic: RoosterLogic, seconds: number) {
  return Array.from({ length: Math.round(seconds * 60) }, () => logic.step(STEP)).flat();
}

describe('Hahn auf dem Mist', () => {
  it('ein Windstoß weht herunter, wer sich nicht festhält', () => {
    const logic = make();
    const [a, b, c] = climbers(logic);
    a.height = b.height = 0.6;
    c.height = 0;
    logic.press(2);
    logic.press(1);
    run(logic, R.windS);
    logic.release(1);
    logic.step(STEP);
    expect(logic.slides(b)).toBe(true);
    expect(logic.slides(a)).toBe(false);
    run(logic, R.slideS + 0.1);
    expect(b.height).toBeLessThan(0.4);
    expect(a.height).toBeCloseTo(0.6, 1);
  });

  it('kurz antippen ist nur eine Finte', () => {
    const logic = make();
    const [a] = climbers(logic);
    a.height = 0.6;
    logic.press(1);
    run(logic, R.feintS / 2);
    logic.release(1);
    expect(logic.step(STEP).map(({ type }) => type)).toEqual(['feint']);
    expect(logic.sides).toEqual([0, 0]);
  });

  it('wer zu lange ausholt, dem geht die Puste aus', () => {
    const logic = make();
    logic.press(1);
    const events = run(logic, 1 / R.holdCost + 0.1);
    expect(events.map(({ type }) => type)).toContain('feint');
    logic.release(1);
    expect(logic.step(STEP).some(({ type }) => type === 'gust')).toBe(false);
  });

  it('festhalten geht nicht ewig, und oben gibt es Punkte', () => {
    const logic = make();
    const [a, b] = climbers(logic);
    logic.press(2);
    expect(run(logic, 1 / R.clingCost + 0.2).map(({ type }) => type)).toContain('tired');
    b.height = 0.999;
    const had = logic.board.get(b.slot);
    run(logic, 0.1);
    expect(logic.board.get(b.slot)).toBe(had + R.top[2]);
    expect(a.power).toBeLessThan(0.5);
  });
});
