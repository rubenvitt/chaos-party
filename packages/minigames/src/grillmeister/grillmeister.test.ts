import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { GRILL_RULES as R, GrillLogic, stufeOf, type Cook, type Sausage } from './logic.ts';

const STEP = 1 / 60;
const make = () => new GrillLogic([1, 2], createMinigameRng(3), 50_000);
function pair(logic: GrillLogic): [Cook, Cook] {
  const [a, b] = logic.cooks;
  if (!a || !b) throw new Error('zwei Köche erwartet');
  return [a, b];
}
function besides(logic: GrillLogic, cook: Cook): Sausage {
  const [sausage] = logic.sausages;
  if (!sausage) throw new Error('kein Würstchen');
  Object.assign(cook, { x: sausage.x, z: sausage.z });
  return sausage;
}

describe('Grillmeister', () => {
  it('je brauner, desto mehr Punkte', () => {
    expect([0.1, 0.4, 0.6, 0.9].map((brown) => stufeOf(brown).points)).toEqual([1, 3, 6, 10]);
  });

  it('gezählt wird erst am eigenen Teller', () => {
    const logic = make();
    const [cook] = pair(logic);
    besides(logic, cook).brown = 0.85;
    expect(logic.grab(1)?.type).toBe('grab');
    logic.step(STEP);
    expect(logic.board.get(1)).toBe(0);
    Object.assign(cook, { ...cook.plate });
    logic.step(STEP);
    expect(logic.board.get(1)).toBe(10);
  });

  it('verkohlt es, hustet, wer es trotzdem nimmt', () => {
    const logic = make();
    const [cook] = pair(logic);
    besides(logic, cook).brown = 0.9999;
    expect(logic.step(STEP).some(({ type }) => type === 'char')).toBe(true);
    expect(logic.grab(1)?.type).toBe('burnt');
    expect(cook.holds).toBeNull();
    expect(cook.stunUntil).toBeGreaterThan(logic.clock.time);
  });

  it('aus der Hand klauen geht, aber nicht sofort zurück', () => {
    const logic = make();
    const [cook, thief] = pair(logic);
    // Weit weg vom Rost, damit keiner stattdessen ein Würstchen greift.
    logic.sausages.length = 0;
    Object.assign(cook, { x: 0, z: 0, holds: 0.9 });
    Object.assign(thief, { x: 1, z: 0 });
    expect(logic.grab(2)?.type).toBe('steal');
    expect(thief.holds).toBe(0.9);
    while (logic.clock.time < cook.waitUntil) logic.step(STEP);
    expect(logic.clock.time).toBeLessThan(R.safeS);
    expect(logic.grab(1)?.type).toBe('miss');
  });
});
