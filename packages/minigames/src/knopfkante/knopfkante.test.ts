import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { KNOPF_RULES as R, KnopfLogic, type Button, type KnopfEvent } from './logic.ts';

const STEP = 1 / 60;
const make = () => new KnopfLogic([1, 2], createMinigameRng(3), 48_000);
function run(logic: KnopfLogic, seconds: number): KnopfEvent[] {
  const events: KnopfEvent[] = [];
  for (let n = 0; n < seconds * 60; n++) events.push(...logic.step(STEP));
  return events;
}
function put(logic: KnopfLogic, id: number, slot: 1 | 2, at: Partial<Button>): Button {
  const button = { id, slot, x: 0, z: 0, vx: 0, vz: 0, fellAt: null, pushedBy: slot, ...at };
  logic.buttons.push(button);
  return button;
}

describe('Knopfkante', () => {
  it('Halten lädt auf und wieder ab, Loslassen schnipst', () => {
    const logic = make();
    logic.press(1);
    const me = logic.flicker(1);
    if (!me) throw new Error('kein Fingerhut');
    const { x } = me;
    run(logic, R.chargeS);
    expect(logic.charge(me)).toBeGreaterThan(0.95);
    run(logic, R.chargeS / 2);
    expect(logic.charge(me)).toBeCloseTo(0.5, 1);
    // Beim Ausholen steht der Fingerhut still.
    expect(me.x).toBe(x);
    expect(logic.release(1)?.type).toBe('flick');
    expect(me.left).toBe(R.buttons - 1);
  });

  it('hinten zählt am meisten, unter dem Tisch gar nichts', () => {
    const logic = make();
    const worth = [3, 1, -1, -2.5, -4].map((z) => logic.worth({ z, fellAt: null }));
    expect(worth).toEqual([0, 1, 2, 3, 5]);
    expect(logic.worth({ z: -4, fellAt: 1 })).toBe(0);
  });

  it('ein Treffer schubst den fremden Knopf über die Kante', () => {
    const logic = make();
    const victim = put(logic, 50, 2, { z: -3.9 });
    put(logic, 51, 1, { z: -2.5, vz: -8 });
    expect(logic.live(2)).toBe(5);
    const events = run(logic, 1);
    expect(events.some(({ type }) => type === 'clack')).toBe(true);
    expect(victim.fellAt).not.toBeNull();
    expect(victim.pushedBy).toBe(1);
    expect(logic.live(2)).toBe(0);
  });

  it('gezählt wird, was am Rundenende liegt; die letzte Runde zählt doppelt', () => {
    const logic = make();
    for (let round = 0; round < R.rounds; round++) {
      while (logic.round < round) logic.step(STEP);
      const before = logic.board.get(1);
      put(logic, 60 + round, 1, { z: -4 });
      expect(logic.live(1)).toBe(before + 5 * (R.weights[round] ?? 1));
      while (!logic.counted) logic.step(STEP);
      expect(logic.board.get(1)).toBe(before + 5 * (R.weights[round] ?? 1));
    }
    while (!logic.finished) logic.step(STEP);
    expect(logic.live(1)).toBe(5 + 5 + 10);
  });

  it('wer zu lange ausholt, dessen Knopf geht von selbst los', () => {
    const logic = make();
    while (logic.roundTime < R.lastFlickS - 0.3) logic.step(STEP);
    logic.press(1);
    expect(run(logic, 0.4).some(({ type }) => type === 'flick')).toBe(true);
    expect(logic.press(1)).toBeNull();
  });
});
