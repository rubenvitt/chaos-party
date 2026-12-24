import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { UHR_RULES as R, UhrLogic, type UhrEvent } from './logic.ts';

const STEP = 1 / 60;
const LAG = 0.05;

const game = () => new UhrLogic([1, 2], createMinigameRng(6), 45_000);

function until(logic: UhrLogic, at: number) {
  const events: UhrEvent[] = [];
  while (logic.clock.time < at && !logic.finished) events.push(...logic.step(STEP));
  return events;
}

function handOf(logic: UhrLogic, slot: 1 | 2) {
  const hand = logic.hand(slot);
  if (!hand) throw new Error('Zeiger fehlt');
  return hand;
}

describe('Zwölf-Uhr-Stopp', () => {
  it('der Zeiger steht zu jedem Durchgang genau auf der Zwölf', () => {
    const logic = game();
    const hand = handOf(logic, 1);
    for (const [lap, pass] of hand.passes.entries()) {
      expect(logic.angleAt(hand, pass)).toBeCloseTo(lap * 360);
    }
    const [first = 0, second = 0] = hand.passes;
    expect(logic.angleAt(hand, first - (logic.laps[0] ?? 0) / 4)).toBeCloseTo(-90);
    expect(logic.angleAt(hand, (first + second) / 2)).toBeCloseTo(180);
  });

  it.each([0, 1, 2])('Umdrehung %i: genau gestoppt gibt es den Höchstwert und den Gong', (lap) => {
    const logic = game();
    const hand = handOf(logic, 1);
    until(logic, (hand.passes[lap] ?? 0) + LAG - STEP / 2);
    const event = logic.stop(1);
    expect(event).toMatchObject({ type: 'stop', gong: true });
    expect(hand.lap).toBe(lap);
    expect(logic.board.get(1)).toBeGreaterThanOrEqual((R.worth[lap] ?? 0) + R.gongBonus - 1);
    // Ein Stopp gilt endgültig.
    expect(logic.stop(1)).toBeNull();
  });

  it('weit daneben zählt nichts, gar nicht gestoppt auch nicht', () => {
    const logic = game();
    const hand = handOf(logic, 1);
    until(logic, ((hand.passes[0] ?? 0) + (hand.passes[1] ?? 0)) / 2);
    expect(logic.stop(1)).toMatchObject({ points: 0, gong: false });
    const events = until(logic, (handOf(logic, 2).passes[2] ?? 0) + 0.5);
    expect(events).toContainEqual({ type: 'asleep', slot: 2 });
    expect(logic.board.get(2)).toBe(0);
  });

  it('jede Runde dreht schneller und ist für alle gleich lang', () => {
    const logic = game();
    const first = logic.laps[0] ?? 0;
    until(logic, 12);
    expect(logic.round).toBeGreaterThan(0);
    expect(logic.laps[0]).toBeLessThan(first);
    const [a, b] = [handOf(logic, 1).passes, handOf(logic, 2).passes];
    expect((a[2] ?? 0) - (a[0] ?? 0)).toBeCloseTo((b[2] ?? 0) - (b[0] ?? 0));
  });
});
