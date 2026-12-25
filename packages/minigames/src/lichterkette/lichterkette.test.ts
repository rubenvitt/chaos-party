import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { KETTE_RULES as R, KetteLogic, ringBulb, type KetteEvent } from './logic.ts';

const STEP = 1 / 60;
const make = (slots: readonly Slot[] = [1]) => new KetteLogic(slots, createMinigameRng(3), 40_000);
const run = (logic: KetteLogic, seconds: number) => {
  const events: KetteEvent[] = [];
  for (let t = 0; t < seconds; t += STEP) events.push(...logic.step(STEP));
  return events;
};
/** Läuft bis kurz nach dem nächsten Sprung und drückt A. */
function tapNext(logic: KetteLogic, slot: Slot): KetteEvent | null {
  const from = logic.runner(slot)?.bulb;
  for (let step = 0; step < 60 && logic.runner(slot)?.bulb === from; step++) logic.step(STEP);
  run(logic, logic.hopS / 2);
  return logic.light(slot);
}

describe('Lichterkette', () => {
  it('eine wachsende Reihe zählt mehr, höchstens vier', () => {
    const logic = make();
    const points = Array.from({ length: 6 }, () => {
      const event = tapNext(logic, 1);
      return event?.type === 'lit' ? event.points : null;
    });
    expect(points).toEqual([1, 2, 3, 4, 4, 4]);
  });

  it('eine brennende Lampe gibt einen Kurzschluss, der Lichtpunkt bleibt stehen', () => {
    const logic = make([1, 2]);
    const next = ringBulb((logic.runner(1)?.bulb ?? 0) + (logic.runner(1)?.dir ?? 1));
    logic.bulbs.claim(next, 2);
    logic.outAt[next] = 30;
    expect(tapNext(logic, 1)).toMatchObject({ type: 'short', bulb: next });
    expect(logic.light(1)).toBeNull();
    run(logic, R.shortS - 0.1);
    expect(logic.runner(1)?.bulb).toBe(next);
    run(logic, logic.hopS + 0.2);
    expect(logic.runner(1)?.bulb).not.toBe(next);
  });

  it('flackernde Lampen darf man schnappen, danach gehen sie aus', () => {
    const logic = make([1, 2]);
    const next = ringBulb((logic.runner(1)?.bulb ?? 0) + (logic.runner(1)?.dir ?? 1));
    logic.bulbs.claim(next, 2);
    logic.outAt[next] = 1.5;
    expect(tapNext(logic, 1)).toMatchObject({ type: 'lit', stolen: true });
    expect(run(logic, R.burnS + 0.1)).toContainEqual({ type: 'out', slot: 1, bulb: next });
    expect(logic.bulbs.at(next)).toBe(0);
  });

  it('B dreht um', () => {
    const logic = make();
    const { bulb = 0, dir = 1 } = logic.runner(1) ?? {};
    expect(logic.turn(1)).toEqual({ type: 'turn', slot: 1 });
    expect(logic.turn(1)).toBeNull();
    run(logic, R.hopS[0] + 0.05);
    expect(logic.runner(1)?.bulb).toBe(ringBulb(bulb - dir));
  });
});
