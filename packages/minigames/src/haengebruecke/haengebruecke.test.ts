import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { against, BRIDGE_RULES as R, BridgeLogic, type Lean } from './logic.ts';

const STEP = 1 / 60;
const make = (seed = 3) => new BridgeLogic([1, 2, 3, 4], createMinigameRng(seed), 45_000);

function run(logic: BridgeLogic, seconds: number) {
  return Array.from({ length: Math.round(seconds * 60) }, () => logic.step(STEP)).flat();
}

const other = (lean: Lean): Lean => (lean === 'a' ? 'b' : 'a');

/** Bis genau zum nächsten Durchgang durch die Mitte. */
function pass(logic: BridgeLogic): Lean {
  run(logic, logic.beat.nextAt - logic.clock.time + STEP);
  return against(logic.beat.count);
}

describe('Hängebrücke', () => {
  it('gegen den Schwung gelehnt wird sie ruhiger, mit ihm gelehnt wilder', () => {
    const logic = make();
    const lean = pass(logic);
    const before = logic.swing;
    expect(logic.press(1, lean)).toMatchObject({ type: 'brake', grade: 'perfect' });
    const calmer = logic.swing;
    expect(calmer).toBeLessThan(before);
    expect(logic.press(2, other(lean))?.type).toBe('rock');
    expect(logic.swing).toBeGreaterThan(calmer);
    expect(logic.press(2, lean)).toBeNull();
  });

  it('ein zweiter Druck im selben Durchgang bringt nichts und schaukelt auf', () => {
    const logic = make();
    const lean = pass(logic);
    logic.press(1, lean);
    const points = logic.board.get(1);
    expect(logic.press(1, lean)?.type).toBe('rock');
    expect(logic.board.get(1)).toBe(points);
  });

  it('Bremsen lohnt sich umso mehr, je wilder es zugeht', () => {
    const points = (swing: number) => {
      const logic = make();
      const lean = pass(logic);
      logic.swing = swing;
      logic.press(1, lean);
      return logic.board.get(1);
    };
    expect(points(R.calm)).toBe(R.points.perfect);
    expect(points(1)).toBe(R.points.perfect + R.wild.perfect);
  });

  it('nur bei ruhiger Brücke kommen die Melonen heil an', () => {
    const arrive = (swing: number) => {
      const logic = make();
      for (let step = 0; step < (2 + R.cartS + 0.1) * 60; step++) {
        logic.swing = swing;
        logic.step(STEP);
      }
      return logic.shared;
    };
    expect(arrive(R.calm)).toBe(R.melons);
    expect(arrive(1)).toBe(0);
  });

  it('wer döst, zählt beim Bremsen kaum mit', () => {
    const braked = (awake: boolean) => {
      const logic = make();
      run(logic, 4.2);
      if (awake) for (const slot of [2, 3, 4] as const) logic.press(slot, 'a');
      const lean = pass(logic);
      logic.swing = 0.9;
      logic.press(1, lean);
      return 0.9 - logic.swing;
    };
    expect(braked(false)).toBeGreaterThan(braked(true) * 1.5);
  });
});
