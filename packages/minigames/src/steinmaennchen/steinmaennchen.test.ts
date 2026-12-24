import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { STEIN_RULES as R, SteinLogic, stoneSize, type SteinEvent, type Stone } from './logic.ts';

const STEP = 1 / 60;

function game() {
  const logic = new SteinLogic([1, 2], createMinigameRng(3), 50_000);
  const cairn = logic.cairn(1);
  if (!cairn) throw new Error('Turm fehlt');
  return { logic, cairn };
}
function run(logic: SteinLogic, seconds: number): SteinEvent[] {
  return Array.from({ length: Math.round(seconds / STEP) }, () => logic.step(STEP)).flat();
}
/** Wartet, bis die Krähe ungefähr bei `x` ist, und lässt fallen. */
function dropAt(logic: SteinLogic, x: number): SteinEvent[] {
  const cairn = logic.cairn(1);
  if (!cairn) throw new Error('Turm fehlt');
  for (let n = 0; n < 600 && Math.abs(logic.crowX(cairn) - x) > 0.06; n++) logic.step(STEP);
  logic.drop(1);
  return run(logic, 0.9).filter((event) => 'slot' in event && event.slot === 1);
}
const stone = (id: number, x: number, y: number, size: { w: number; h: number }): Stone => ({
  ...{ id, look: 0, x, y },
  ...size,
});

describe('Steinmännchen', () => {
  it('ein mittig gelegter Stein bleibt liegen und zählt seine Höhe', () => {
    const { logic, cairn } = game();
    expect(dropAt(logic, 0).map(({ type }) => type)).toEqual(['land']);
    expect(cairn.stones).toHaveLength(2);
    expect(logic.board.get(1)).toBe(Math.round(stoneSize({ size: 0, upright: false }).h * 20));
  });

  it('hochkant ist höher, aber schmaler', () => {
    const { logic, cairn } = game();
    expect(logic.turn(1)?.type).toBe('turn');
    expect(cairn.held?.upright).toBe(true);
    const [flat, tall] = [false, true].map((upright) => stoneSize({ size: 1, upright }));
    expect(tall?.h).toBe(flat?.w);
    expect(tall?.w).toBe(flat?.h);
  });

  it('Wind wirft einen schiefen hohen Turm um, einen geraden nicht', () => {
    const build = (lean: number) => {
      const { logic, cairn } = game();
      const size = stoneSize({ size: 1, upright: true });
      for (let n = 0; n < 4; n++) {
        cairn.stones.push(stone(n + 90, lean * (n + 1), R.rock.h + n * size.h, size));
      }
      const events = run(logic, 9);
      expect(events.map(({ type }) => type)).toEqual(expect.arrayContaining(['warn', 'wind']));
      return events.some((event) => event.type === 'topple' && event.slot === 1);
    };
    expect(build(0)).toBe(false);
    // Neigt sich in beide Windrichtungen zugleich nicht: Eine Seite reicht.
    expect(build(0.06) || build(-0.06)).toBe(true);
  });

  it('nach einem Sturz zählt nur noch, was steht, und die Krähe macht Pause', () => {
    const { logic, cairn } = game();
    const flat = stoneSize({ size: 0, upright: false });
    cairn.stones.push(stone(90, 0, R.rock.h, flat));
    cairn.held = { size: 3, upright: false };
    const events = dropAt(logic, 1);
    const topple = events.find((event) => event.type === 'topple');
    expect(topple).toMatchObject({ fallen: [{ side: 1 }] });
    expect(logic.board.get(1)).toBe(Math.round(flat.h * 20));
    expect(cairn.held).toBeNull();
  });
});
