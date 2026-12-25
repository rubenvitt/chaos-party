import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { ARK_RULES as R, ArkLogic, type Leak } from './logic.ts';

const STEP = 1 / 60;
const make = (seed = 3) => new ArkLogic([1, 2, 3, 4], createMinigameRng(seed), 45_000);

function run(logic: ArkLogic, seconds: number) {
  return Array.from({ length: Math.round(seconds * 60) }, () => logic.step(STEP)).flat();
}

/** Ein Leck genau unter Person 1, sonst keines. */
function leakAt(logic: ArkLogic, big: boolean): Leak {
  const { x = 0, z = 0 } = logic.worker(1) ?? {};
  const leak = { id: 99, x, z, big, at: 0, left: (big ? R.big : R.small).hits };
  logic.leaks.splice(0, logic.leaks.length, leak);
  return leak;
}

/** So viele Schläge, jeder mit genug Abstand. */
const hammer = (logic: ArkLogic, times: number) =>
  Array.from({ length: times }, () => {
    const event = logic.press(1);
    run(logic, R.swingS + 0.02);
    return event?.type;
  });

describe('Arche zimmern', () => {
  it('jeder Schlag zählt, der letzte Nagel dichtet ab und bringt mehr', () => {
    const logic = make();
    const leak = leakAt(logic, false);
    expect(hammer(logic, 2)).toEqual(['nail', 'sealed']);
    expect(logic.leaks).not.toContain(leak);
    expect(logic.board.get(1)).toBe(R.small.hits + R.small.bonus);
  });

  it('das große Leck bringt je Schlag nicht mehr, flutet das Boot aber viel schneller', () => {
    const rate = ({ bonus, hits }: { readonly bonus: number; readonly hits: number }) =>
      (hits + bonus) / hits;
    // Das ist die Versuchung: Für einen selbst lohnen sich die kleinen Lecks.
    expect(rate(R.small)).toBeGreaterThanOrEqual(rate(R.big));
    const water = (big: boolean) => {
      const logic = make();
      logic.water = 20;
      leakAt(logic, big);
      for (let step = 0; step < 40; step++) logic.step(STEP);
      return logic.water;
    };
    expect(water(true)).toBeGreaterThan(20);
    expect(water(false)).toBeLessThan(20);
  });

  it('ein Schlag ins Leere trifft den Daumen, kurz nach einem dichten Leck aber nicht', () => {
    const logic = make();
    leakAt(logic, false);
    hammer(logic, 2);
    logic.leaks.length = 0;
    expect(logic.press(1)).toBeNull();
    run(logic, 1);
    logic.leaks.length = 0;
    expect(logic.press(1)?.type).toBe('thumb');
    leakAt(logic, false);
    run(logic, R.thumbS / 2);
    expect(logic.press(1)).toBeNull();
  });

  it('ohne Hilfe sinkt die Stufe, bis nichts mehr übrig ist', () => {
    const logic = make();
    expect(logic.tier).toBe(3);
    run(logic, 45);
    expect([logic.shared, logic.tier]).toEqual([0, 0]);
  });
});
