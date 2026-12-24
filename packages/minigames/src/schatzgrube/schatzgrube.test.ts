import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { GRUBEN_RULES as R, GrubenLogic, type GrubenEvent } from './logic.ts';

const STEP = 1 / 60;
const make = () => new GrubenLogic([1, 2], createMinigameRng(3), 50_000);
function run(logic: GrubenLogic, seconds: number): GrubenEvent[] {
  const events: GrubenEvent[] = [];
  for (let n = 0; n < seconds * 60; n++) events.push(...logic.step(STEP));
  return events;
}
/** Gräbt Schicht für Schicht bis `depth`. */
function dig(logic: GrubenLogic, depth: number): void {
  while ((logic.digger(1)?.floor ?? depth) < depth && !logic.finished) {
    logic.dig(1);
    logic.step(STEP);
  }
}

describe('Schatzgrube', () => {
  it('jede tiefere Schicht ist mehr wert, sicher ist sie erst oben', () => {
    const logic = make();
    dig(logic, 3);
    expect(logic.bank.pot(1)).toBe(1 + 2 + 3);
    expect(logic.board.get(1)).toBe(0);
    logic.climb(1);
    run(logic, 1);
    expect(logic.board.get(1)).toBe(6);
    expect(logic.bank.pot(1)).toBe(0);
  });

  it('das Wasser spült weg, wer zu lange unten bleibt', () => {
    const logic = make();
    dig(logic, 8);
    const washed = run(logic, R.floodS - R.drainS).filter(({ type }) => type === 'washed');
    expect(washed).toHaveLength(1);
    expect(logic.board.get(1)).toBe(0);
    expect(logic.digger(1)?.floor).toBe(0);
  });

  it('jeder Schwall blubbert vorher', () => {
    const logic = make();
    let before = logic.water;
    for (let n = 0; n < 10 * 60; n++) {
      const announced = logic.gush;
      logic.step(STEP);
      // Schneller als das ruhige Steigen geht es nur im angekündigten Schwall.
      const pace = (before - logic.water) / STEP;
      if (pace > 2) expect(announced).not.toBeNull();
      before = logic.water;
    }
  });

  it('ein Druck kurz vor dem nächsten Spatenstich geht nicht verloren', () => {
    const logic = make();
    logic.dig(1);
    run(logic, R.digS - 0.1);
    expect(logic.dig(1)).toBeNull();
    run(logic, 0.15);
    expect(logic.digger(1)?.floor).toBe(2);
  });

  it('der Maulwurf holt sich die tiefste Grube, außer man klettert rechtzeitig', () => {
    const logic = make();
    while (!logic.mole) {
      if ((logic.digger(1)?.floor ?? 0) < R.moleDepth) logic.dig(1);
      logic.step(STEP);
    }
    expect(logic.mole.target.slot).toBe(1);
    logic.climb(1);
    expect(run(logic, R.moleWarnS + 0.1).some(({ type }) => type === 'stolen')).toBe(false);
  });
});
