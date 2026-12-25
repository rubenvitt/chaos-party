import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { KITE_RULES, KiteLogic, type Kite, type KiteEvent } from './logic.ts';

const R = KITE_RULES;
const STEP = 1 / 60;

function make(slots: readonly Slot[] = [1], seed = 3): { logic: KiteLogic; kite: Kite } {
  const logic = new KiteLogic(slots, createMinigameRng(seed), 45_000);
  const kite = logic.kites[0];
  if (!kite) throw new Error('kein Drachen');
  return { logic, kite };
}

/** Hält jeden Drachen gerade, solange die Zeit läuft. */
function calm(logic: KiteLogic, seconds: number): KiteEvent[] {
  const events: KiteEvent[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    for (const kite of logic.kites) Object.assign(kite, { tilt: 0, spin: 0 });
    events.push(...logic.step(STEP));
  }
  return events;
}

describe('Drachensteigen', () => {
  it('ruhig gehalten steigt er, im Aufwind bis ganz nach oben', () => {
    const { logic, kite } = make();
    calm(logic, 12);
    const alone = kite.y;
    expect(alone).toBeGreaterThan(R.minY + 3);
    logic.thermal = { x: kite.x, from: 0, until: 99 };
    calm(logic, 8);
    expect(kite.y).toBeGreaterThan(alone + 1.2);
  });

  it('zu schief trudelt er ab', () => {
    const { logic, kite } = make();
    Object.assign(kite, { y: 6, tilt: R.crash + 0.1 });
    expect(logic.step(STEP)).toContainEqual({ type: 'crash', slot: 1 });
    for (let n = 0; n < 60; n++) logic.step(STEP);
    expect(kite.y).toBeLessThan(4);
  });

  it('der Höchste bekommt am meisten, am Boden gibt es nichts', () => {
    const { logic } = make([1, 2, 3]);
    logic.kites.forEach((kite, index) => Object.assign(kite, { y: [7, 5, R.minY][index] }));
    for (const kite of logic.kites) kite.freeUntil = 99;
    for (let n = 0; n < 60; n++) {
      Object.assign(logic.kites[2] ?? {}, { y: R.minY });
      for (const kite of logic.kites) Object.assign(kite, { tilt: 0, spin: 0 });
      logic.step(STEP);
    }
    const [first = 0, second = 0, third] = [1, 2, 3].map((slot) => logic.board.get(slot as Slot));
    expect(first).toBeGreaterThan(second);
    expect(second).toBeGreaterThan(0);
    expect(third).toBe(0);
  });

  it('zu nah beieinander verheddern sich zwei, danach sind sie kurz frei', () => {
    const { logic } = make([1, 2]);
    for (const kite of logic.kites) Object.assign(kite, { x: 0, y: 5 });
    const events = logic.step(STEP);
    expect(events).toContainEqual(expect.objectContaining({ type: 'tangle', a: 1, b: 2 }));
    expect(logic.kites.every((kite) => logic.falling(kite))).toBe(true);
    expect(calm(logic, 1.5).some(({ type }) => type === 'tangle')).toBe(false);
  });

  it('jede Böe kommt mit Ansage', () => {
    const { logic } = make();
    const gusts = calm(logic, 44).filter(({ type }) => type === 'warn' || type === 'gust');
    expect(gusts.length).toBeGreaterThan(6);
    for (const [index, { type }] of gusts.entries()) {
      expect(type).toBe(index % 2 === 0 ? 'warn' : 'gust');
    }
  });
});
