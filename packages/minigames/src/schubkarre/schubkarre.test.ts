import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { BarrowLogic, KARREN_RULES, loadValue, type Barrow, type BarrowEvent } from './logic.ts';

const R = KARREN_RULES;
const STEP = 1 / 60;

function make(slots: readonly Slot[] = [1], seed = 3): { logic: BarrowLogic; barrow: Barrow } {
  const logic = new BarrowLogic(slots, createMinigameRng(seed), 45_000);
  const barrow = logic.barrows[0];
  if (!barrow) throw new Error('keine Karre');
  return { logic, barrow };
}

/** Fährt mit `load` Kürbissen geradeaus und wendet dann scharf. */
function hairpin(load: number): BarrowEvent[] {
  const { logic, barrow } = make();
  logic.pumpkins.length = 0;
  Object.assign(barrow, { x: -4, z: 3, vx: 4, vz: 0, heading: Math.PI / 2, load });
  logic.steer(1, -1, 0);
  const events: BarrowEvent[] = [];
  for (let n = 0; n < 60; n++) events.push(...logic.step(STEP));
  return events;
}

describe('Schubkarre', () => {
  it('jeder Kürbis mehr macht die ganze Fuhre wertvoller', () => {
    expect([1, 2, 3, 4, 5, 6].map(loadValue)).toEqual([1, 3, 6, 10, 15, 21]);
    const { logic, barrow } = make();
    Object.assign(barrow, { x: 0, z: 1, load: 4 });
    expect(logic.step(STEP)).toContainEqual({ type: 'sell', slot: 1, load: 4, points: 10 });
    expect(barrow.load).toBe(0);
  });

  it('leer darf man scharf wenden, voll kippt die Karre', () => {
    expect(hairpin(0).some(({ type }) => type === 'tip')).toBe(false);
    expect(hairpin(5)).toContainEqual({ type: 'tip', slot: 1, lost: 5 });
  });

  it('gekippte Kürbisse liegen wieder im Feld und sind erreichbar', () => {
    const { logic, barrow } = make();
    logic.pumpkins.length = 0;
    Object.assign(barrow, { x: 5.5, z: 0, load: 5, lean: 1.2 });
    logic.step(STEP);
    expect(barrow.load).toBe(0);
    expect(logic.dizzy(barrow)).toBe(true);
    expect(logic.pumpkins.length).toBeGreaterThanOrEqual(5);
    for (const { x, z } of logic.pumpkins) {
      expect(Math.hypot(x, z)).toBeLessThanOrEqual(R.radius - R.body + 0.35);
    }
  });

  it('eine Fuhre fasst höchstens sechs Kürbisse', () => {
    const { logic, barrow } = make();
    barrow.load = R.capacity;
    logic.pumpkins.push({ id: 99, x: barrow.x, z: barrow.z });
    logic.step(STEP);
    expect(barrow.load).toBe(R.capacity);
  });
});
