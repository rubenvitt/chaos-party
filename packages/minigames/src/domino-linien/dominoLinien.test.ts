import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { DOMINO_RULES as R, DominoLogic, type DominoEvent } from './logic.ts';

const STEP = 1 / 60;
/** Leerer Tisch ohne Gold, damit nur die gelegten Reihen zählen. */
function make(slots: readonly Slot[] = [1]) {
  const logic = new DominoLogic(slots, createMinigameRng(3), 44_000);
  logic.stones.length = 0;
  return logic;
}
const run = (logic: DominoLogic, seconds: number) => {
  const events: DominoEvent[] = [];
  for (let t = 0; t < seconds; t += STEP) events.push(...logic.step(STEP));
  return events;
};
/** Zieht eine gerade Reihe von (x, z) aus nach rechts bzw. hinten. */
function draw(logic: DominoLogic, slot: Slot, x: number, z: number, along: 'x' | 'z', s: number) {
  Object.assign(logic.layer(slot) ?? {}, { x, z });
  logic.setStick(slot, along === 'x' ? 1 : 0, along === 'z' ? 1 : 0);
  logic.hold(slot, true);
  run(logic, s);
  logic.hold(slot, false);
  logic.setStick(slot, 0, 0);
}
const falls = (events: readonly DominoEvent[], by: Slot) =>
  events.filter((event) => event.type === 'fall' && event.by === by).length;

describe('Domino-Linien', () => {
  it('eine lückenlose Reihe fällt ganz', () => {
    const logic = make();
    draw(logic, 1, -5, 0, 'x', 2);
    const laid = logic.stones.length;
    expect(laid).toBeGreaterThan(10);
    expect(falls(run(logic, R.layS + R.toppleS - 2.2), 1)).toBe(laid);
    expect(logic.board.entries()[0]?.score).toBe(laid);
  });

  it('an einer Lücke hört die Welle auf', () => {
    const logic = make();
    draw(logic, 1, -5, 0, 'x', 1);
    const before = logic.stones.length;
    draw(logic, 1, 2, 0, 'x', 1);
    expect(logic.stones.length).toBeGreaterThan(before + 3);
    expect(falls(run(logic, R.layS + 1.3), 1)).toBe(before);
  });

  it('Gold zählt mehr und leitet weiter', () => {
    const logic = make();
    logic.stones.push({ id: 900, x: -4.4, z: 0.3, slot: null, heading: 0, by: null, fallenAt: 0 });
    draw(logic, 1, -5, 0, 'x', 1);
    const laid = logic.stones.length - 1;
    run(logic, R.layS + 1);
    expect(logic.board.entries()[0]?.score).toBe(laid + R.goldPoints);
  });

  it('wer kreuzt, kippt fremde Steine an der Kreuzung, aber nicht die ganze Reihe', () => {
    const logic = make([1, 2]);
    draw(logic, 2, -7, 0, 'x', 3);
    const row = logic.stones.length;
    draw(logic, 1, -4, -1.4, 'z', 0.75);
    const events = run(logic, R.layS + 1);
    const stolen = events.filter(
      (event) => event.type === 'fall' && event.by === 1 && event.stolen,
    );
    expect(stolen.length).toBeGreaterThan(0);
    expect(stolen.length).toBeLessThan(row / 3);
    expect(falls(events, 2)).toBe(row - stolen.length);
  });

  it('nach jeder Runde ist der Tisch leer und der Vorrat voll', () => {
    const logic = make([1, 2]);
    draw(logic, 1, -5, 0, 'x', 2);
    const events = run(logic, R.layS + R.toppleS);
    expect(events).toContainEqual({ type: 'round', round: 1 });
    expect(logic.stones.every(({ slot }) => slot === null)).toBe(true);
    expect(logic.layer(1)?.left).toBe(R.stones);
  });
});
