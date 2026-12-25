import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { SHEET_RULES as R, SheetLogic, type Bomb } from './logic.ts';

const STEP = 1 / 60;
// Ohne Aufstellung spielen 1 und 4 gegen 2 und 3.
const make = (seed = 3) => new SheetLogic([1, 2, 3, 4], createMinigameRng(seed), 45_000);
function run(logic: SheetLogic, seconds: number) {
  return Array.from({ length: Math.round(seconds * 60) }, () => logic.step(STEP)).flat();
}

const flyTo = (to: number, until: number): Bomb => ({
  ...{ state: 'fly', side: 0, from: 0, to, start: 0, until },
});
/** Seite 0 hat die Bombe gefangen und wartet aufs „Hopp“. */
function caught() {
  const logic = make();
  logic.bomb = flyTo(0, 0.5);
  run(logic, 0.55);
  expect(logic.bomb.state).toBe('held');
  return logic;
}

describe('Laken-Schleuder', () => {
  it('eine Person zieht das Laken zu sich, zusammen ist es straff', () => {
    const logic = make();
    logic.press(1);
    run(logic, 0.5);
    expect(logic.sheets[0].at * logic.end(1)).toBeGreaterThan(1);
    const { at } = logic.sheets[0];
    logic.press(4);
    run(logic, 0.5);
    expect(logic.sheets[0].at).toBeCloseTo(at, 5);
    expect(logic.sheets[0].taut).toBe(true);
  });

  it('ein straffes Laken lässt die Bombe platzen', () => {
    const logic = make();
    logic.bomb = flyTo(0, 0.5);
    logic.press(1);
    logic.press(4);
    expect(run(logic, 0.55).map(({ type }) => type)).toContain('taut');
    expect(logic.sides).toEqual([0, R.splash[0]]);
  });

  it('gemeinsam beim Hopp gezogen fliegt sie schnell und geradeaus', () => {
    const logic = caught();
    run(logic, R.hoppS - 0.05);
    logic.press(1);
    logic.press(4);
    expect(run(logic, 0.1)).toContainEqual({ type: 'fling', side: 0, together: true });
    const { bomb } = logic;
    if (bomb.state !== 'fly') throw new Error('Bombe fliegt nicht');
    expect(Math.abs(bomb.to - bomb.from)).toBeLessThan(0.5);
    expect(bomb.until - bomb.start).toBeLessThan(1.4);
  });

  it('zieht eine Person früher, fliegt sie krumm zu deren Seite', () => {
    const logic = caught();
    run(logic, R.hoppS - 0.1);
    logic.press(1);
    run(logic, 0.2);
    logic.press(4);
    run(logic, 0.05);
    const { bomb } = logic;
    if (bomb.state !== 'fly') throw new Error('Bombe fliegt nicht');
    expect((bomb.to - bomb.from) * logic.end(1)).toBeGreaterThan(1.5);
    expect(bomb.until - bomb.start).toBeGreaterThan(1.7);
  });

  it('allein zieht der Pfosten das Laken zurück', () => {
    const crews = [[1], [2, 3]] as const;
    const logic = new SheetLogic([1, 2, 3], createMinigameRng(3), 45_000, crews);
    run(logic, 0.5);
    expect(logic.sheets[0].at * logic.end(1)).toBeLessThan(-1);
    logic.press(1);
    run(logic, 1);
    expect(logic.sheets[0].at * logic.end(1)).toBeGreaterThan(1);
  });
});
