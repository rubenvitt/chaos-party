import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { SOAPBOX_RULES, SoapboxLogic, type Kart, type SoapboxEvent } from './logic.ts';

const R = SOAPBOX_RULES;
const STEP = 1 / 60;

function make(slots: readonly Slot[] = [1], seed = 3): { logic: SoapboxLogic; kart: Kart } {
  const logic = new SoapboxLogic(slots, createMinigameRng(seed), 45_000);
  const kart = logic.karts[0];
  if (!kart) throw new Error('keine Kiste');
  return { logic, kart };
}

function run(logic: SoapboxLogic, seconds: number): SoapboxEvent[] {
  const events: SoapboxEvent[] = [];
  for (let t = 0; t < seconds; t += STEP) events.push(...logic.step(STEP));
  return events;
}

describe('Seifenkisten-Hang', () => {
  it('rollt nach dem ersten Lenken los und wird von allein schneller', () => {
    const { logic, kart } = make();
    logic.bales.length = 0;
    run(logic, 1);
    expect(kart.distance).toBe(0);
    logic.steer(1, 0.5, 0);
    run(logic, 4);
    expect(kart.speed).toBeGreaterThan(R.speed * 0.85);
  });

  it('ein Strohballen bremst und fliegt nach vorn davon', () => {
    const { logic, kart } = make();
    logic.ramps.length = 0;
    logic.bales.length = 0;
    const bale = { id: 0, x: 11, z: 0, vx: 0, vz: 0 };
    logic.bales.push(bale);
    Object.assign(kart, { distance: 10, z: 0, speed: 10, resting: false });
    expect(run(logic, STEP)).toContainEqual(expect.objectContaining({ type: 'bale', slot: 1 }));
    expect(kart.speed).toBeLessThan(6);
    run(logic, 0.5);
    expect(bale.x).toBeGreaterThan(12);
  });

  it('über die Schanze fliegt man über das Stroh hinweg', () => {
    const { logic, kart } = make();
    logic.ramps.splice(0, Infinity, { x: 11, z: 0 });
    logic.bales.splice(0, Infinity, { id: 0, x: 15, z: 0, vx: 0, vz: 0 });
    Object.assign(kart, { distance: 10, z: 0, speed: 10, resting: false });
    const types = run(logic, 1.2).map(({ type }) => type);
    expect(types).toEqual(['jump', 'land']);
    expect(kart.distance).toBeGreaterThan(18);
  });

  it('wer weit zurückliegt, wird mitgezogen, und die Erste im Ziel gewinnt', () => {
    const { logic, kart } = make([1, 2]);
    logic.bales.length = 0;
    logic.steer(1, 1, 0);
    const events = run(logic, 44);
    expect(events.at(-1)).toEqual({ type: 'finish', slot: 1 });
    expect(kart.distance).toBeGreaterThanOrEqual(R.course);
    // Orange hat nie gelenkt: im Bild geblieben, aber ohne geschenkte Punkte.
    expect(logic.kart(2)?.distance).toBeGreaterThan(R.course - R.maxGap - 1);
    expect(logic.board.get(2)).toBeLessThan(5);
  });
});
