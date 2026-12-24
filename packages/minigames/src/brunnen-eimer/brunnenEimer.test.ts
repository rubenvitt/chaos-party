import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { BRUNNEN_RULES as R, BrunnenLogic, type BrunnenEvent, type Well } from './logic.ts';

const STEP = 1 / 60;
const make = () => new BrunnenLogic([1, 2], createMinigameRng(3), 50_000);
function well(logic: BrunnenLogic): Well {
  const found = logic.well(1);
  if (!found) throw new Error('kein Brunnen');
  return found;
}
function fill(logic: BrunnenLogic, litres: number): void {
  while (well(logic).water < litres) logic.step(STEP);
}
/** Kurbelt, solange die Spannung unter `limit` bleibt. */
function haul(logic: BrunnenLogic, limit: number): BrunnenEvent {
  for (let n = 0; n < 3000; n++) {
    const me = well(logic);
    if (me.strain + logic.strainOf(me.water) <= limit) {
      const event = logic.pull(1);
      if (event && ['pour', 'full', 'snap'].includes(event.type)) return event;
    }
    logic.step(STEP);
  }
  throw new Error('kam nie oben an');
}

describe('Brunnen-Eimer', () => {
  it('füllt sich nur unten und nie über den Rand', () => {
    const logic = make();
    fill(logic, R.bucket);
    for (let n = 0; n < 60; n++) logic.step(STEP);
    expect(well(logic).water).toBe(R.bucket);
    logic.pull(1);
    well(logic).water = 4;
    logic.step(STEP);
    expect(well(logic).water).toBe(4);
  });

  it('mit Pausen kommt auch ein voller Eimer heil oben an', () => {
    const logic = make();
    fill(logic, R.bucket);
    expect(haul(logic, R.creak).type).toBe('pour');
    expect(logic.board.get(1)).toBe(R.bucket);
  });

  it('ohne Pause reißt das Seil, und der Eimer ist weg', () => {
    const logic = make();
    fill(logic, R.bucket);
    expect(haul(logic, Infinity).type).toBe('snap');
    expect(logic.board.get(1)).toBe(0);
    expect(logic.pull(1)).toBeNull();
  });

  it('Auskippen entlastet das Seil und kostet Wasser', () => {
    const logic = make();
    fill(logic, 8);
    well(logic).strain = 0.7;
    logic.tip(1);
    expect(well(logic).water).toBeCloseTo(8 - R.tip, 0);
    expect(well(logic).strain).toBeLessThan(0.7);
  });

  it('das erste volle Fass beendet das Spiel', () => {
    const logic = make();
    logic.board.set(1, R.barrel - 3);
    fill(logic, 6);
    expect(haul(logic, R.creak).type).toBe('full');
    expect(logic.board.get(1)).toBe(R.barrel);
    expect(logic.finished).toBe(true);
  });
});
