import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { layTrail, LINIE_RULES as R, LinieLogic, TRAILS, type LinieEvent } from './logic.ts';

const STEP = 1 / 60;
const make = () => new LinieLogic([1, 2], createMinigameRng(2), 50_000);

/** Zieht sauber von Tupfer zu Tupfer. */
function follow(logic: LinieLogic, slot: 1 | 2, stop: (event: LinieEvent) => boolean): boolean {
  while (!logic.finished) {
    const pen = logic.pen(slot);
    if (!pen) return false;
    const goal = logic.dotAt(pen.sheet, Math.min(pen.done, R.dots - 1));
    const gap = Math.hypot(goal.x - pen.x, goal.y - pen.y) || 1;
    logic.setStick(slot, ((goal.x - pen.x) / gap) * 0.7, ((goal.y - pen.y) / gap) * 0.7);
    if (logic.step(STEP).some((event) => event.pen.slot === slot && stop(event))) return true;
  }
  return false;
}

describe('Gerade Linie', () => {
  it('jede Kurve liegt auf dem Blech und hat gleichmäßige Tupfer', () => {
    for (const [form] of TRAILS.entries()) {
      const dots = layTrail(form, 1);
      expect(dots).toHaveLength(R.dots);
      const steps = dots.slice(1).map(({ x, y }, n) => {
        return Math.hypot(x - (dots[n]?.x ?? 0), y - (dots[n]?.y ?? 0));
      });
      expect(Math.max(...steps)).toBeLessThan(Math.min(...steps) * 2.5);
      for (const { x, y } of dots) {
        expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThan(R.half * 1.12);
      }
    }
  });

  it('ein Blech ohne Klecks bringt Tupfer, Blech und Extra', () => {
    const logic = make();
    expect(follow(logic, 1, ({ type }) => type === 'sheet')).toBe(true);
    expect(logic.pen(1)?.blots).toBe(0);
    expect(logic.board.get(1)).toBe(R.dots * R.dot + R.sheet + R.clean);
    expect(follow(logic, 1, ({ type }) => type === 'fresh')).toBe(true);
    expect(logic.pen(1)?.sheet).toBe(1);
  });

  it('wer danebengerät, klebt kurz fest, bleibt am letzten Tupfer und verliert das Extra', () => {
    const logic = make();
    const pen = logic.pen(1);
    let left = 6;
    follow(logic, 1, ({ type }) => type === 'dot' && --left === 0);
    const done = pen?.done;
    logic.setStick(1, 0, 1);
    while (pen?.blots === 0) logic.step(STEP);
    expect(pen?.done).toBe(done);
    expect(pen && logic.busy(pen)).toBe(true);
    const before = logic.board.get(1);
    follow(logic, 1, ({ type }) => type === 'sheet');
    expect(logic.board.get(1) - before).toBe((R.dots - (done ?? 0)) * R.dot + R.sheet);
  });

  it('alle bekommen dieselben Bleche', () => {
    const [one, two] = [make(), make()];
    expect(one.trail(4)).toEqual(two.trail(4));
    expect(one.widthOf(9)).toBeLessThan(one.widthOf(0));
  });
});
