import { describe, expect, it } from 'vitest';
import { DIAL_RULES, NumberDial, steerDial } from './dial.ts';

const STEP = 1 / 60;
const FACE = { prompt: 'Wie viele?', icon: '🐑', label: (n: number) => `${String(n)} Schafe` };

function hold(dial: NumberDial, seconds: number): void {
  for (let t = 0; t < seconds; t += STEP) dial.step(STEP);
}

describe('Auswahl-Rad', () => {
  it('ein kurzer Ausschlag dreht um genau eins, in beide Richtungen', () => {
    const dial = new NumberDial(1, 0, 40, 10);
    dial.turn(1);
    hold(dial, DIAL_RULES.delayS / 2);
    dial.turn(0);
    expect(dial.value).toBe(11);
    dial.turn(0, -0.9);
    dial.turn(0);
    expect(dial.value).toBe(10);
    dial.turn(0.2);
    hold(dial, 1);
    expect(dial.value).toBe(10);
  });

  it('gehalten läuft es immer schneller und bleibt in den Grenzen', () => {
    const dial = new NumberDial(1, 0, 200, 0);
    dial.turn(1);
    hold(dial, 1);
    const early = dial.value;
    hold(dial, 1);
    expect(dial.value - early).toBeGreaterThan(early);
    hold(dial, 20);
    expect(dial.value).toBe(200);
  });

  it('festgelegt ist festgelegt, bis die nächste Frage kommt', () => {
    const dial = new NumberDial(1, 0, 40, 10);
    expect(dial.lock()).toBe(true);
    expect(dial.lock()).toBe(false);
    dial.turn(1);
    expect(dial.value).toBe(10);
    dial.reset(3);
    expect(dial).toMatchObject({ value: 3, locked: false });
  });

  it('zeigt am Controller die Zahl mit ihren Nachbarn, am Rand nur einen', () => {
    const dial = new NumberDial(1, 0, 40, 10);
    const open = dial.secret(FACE, true);
    expect(open.options.map(({ label }) => label)).toEqual(['9 Schafe', '10 Schafe', '11 Schafe']);
    expect(open).toMatchObject({ aim: 'zahl-10', pick: null, locked: false });
    dial.reset(0);
    expect(dial.secret(FACE, true).options).toHaveLength(2);
    expect(dial.secret(FACE, false)).toMatchObject({ aim: null, locked: true });
  });

  it('ein Tipp auf den Nachbarn legt ihn fest, Fremdes nicht', () => {
    const dial = new NumberDial(1, 0, 40, 10);
    expect(dial.choose('zahl-20')).toBe(false);
    expect(dial.choose('zahl-11')).toBe(true);
    expect(dial).toMatchObject({ value: 11, locked: true });
    expect(dial.choose('zahl-12')).toBe(false);
    expect(dial.secret(FACE, true)).toMatchObject({ pick: 'zahl-11', aim: null });
  });

  it('Bots drehen es zügig auf ihre Zahl und halten dort', () => {
    for (const target of [0, 9, 12, 35]) {
      const dial = new NumberDial(1, 0, 40, 10);
      for (let n = 0; n < 60 * 4; n++) {
        if (n % 9 === 0) dial.turn(steerDial(dial, target, n % 18 === 0));
        dial.step(STEP);
      }
      expect(dial.value).toBe(target);
    }
  });
});
