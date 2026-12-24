import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { RADIO_RULES as R, RadioLogic, type RadioEvent } from './logic.ts';

const STEP = 1 / 60;

/** Kurbelt jeden Platz mit seiner Drehzahl (Umdrehungen/s, negativ = links herum). */
function crank(logic: RadioLogic, speeds: Partial<Record<Slot, number>>, seconds: number) {
  const events: RadioEvent[] = [];
  const until = logic.clock.time + seconds;
  while (logic.clock.time < until - 1e-9) {
    for (const [slot, speed] of Object.entries(speeds)) {
      const angle = logic.clock.time * speed * Math.PI * 2;
      logic.turn(Number(slot) as Slot, Math.sin(angle), Math.cos(angle));
    }
    events.push(...logic.step(STEP));
  }
  return events;
}
function game(target: number, slots: readonly Slot[] = [1, 2]) {
  const logic = new RadioLogic(slots, createMinigameRng(1), 40_000);
  logic.station = { id: 0, target, from: 0, until: 20 };
  logic.next = { id: 1, target: -target, from: 20, until: 30 };
  return logic;
}

describe('Kurbelradio', () => {
  it('Musik spielt nur im Tempo des Senders, schneller kurbeln bringt nichts', () => {
    const logic = game(1.15);
    crank(logic, { 1: 1.15, 2: 3 }, 4);
    expect(logic.radio(1)?.playing).toBe(true);
    expect(logic.board.get(1)).toBeGreaterThan(8);
    expect(logic.board.get(2)).toBeLessThanOrEqual(1);
  });

  it('die Richtung muss stimmen', () => {
    const logic = game(-0.7);
    crank(logic, { 1: 0.7, 2: -0.7 }, 3);
    expect(logic.board.get(1)).toBe(0);
    expect(logic.board.get(2)).toBeGreaterThan(5);
  });

  it('je länger ohne Aussetzer, desto mehr zählt eine Sekunde', () => {
    const logic = game(1.15);
    crank(logic, { 1: 1.15 }, 2);
    const early = logic.board.get(1);
    const events = crank(logic, { 1: 1.15 }, 4);
    expect((logic.board.get(1) - early) / 4).toBeGreaterThan(early / 2);
    expect(events).toContainEqual({ type: 'groove', slot: 1 });
  });

  it('nur das erste Radio am neuen Sender bekommt den Zuschlag', () => {
    const logic = game(1.15);
    logic.station = { ...logic.station, until: 2 };
    logic.next = { ...logic.next, from: 2, target: -1.15 };
    crank(logic, { 1: 1.15, 2: 1.15 }, 2.05);
    const first = crank(logic, { 1: -1.15 }, 1).filter(({ type }) => type === 'first');
    expect(first).toEqual([{ type: 'first', slot: 1 }]);
    const second = crank(logic, { 1: -1.15, 2: -1.15 }, 1);
    expect(second.some(({ type }) => type === 'first')).toBe(false);
  });

  it('kein Sender gleicht dem vorigen in Tempo und Richtung', () => {
    const logic = new RadioLogic([1], createMinigameRng(5), 40_000);
    const targets: number[] = [];
    while (!logic.finished) {
      logic.step(STEP);
      if (logic.station.target !== targets.at(-1)) targets.push(logic.station.target);
    }
    expect(targets.length).toBeGreaterThanOrEqual(6);
    for (const target of targets) expect(R.tempos).toContain(Math.abs(target));
    expect(targets).toHaveLength(logic.station.id + 1);
  });
});
