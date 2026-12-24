import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { KISSEN_RULES as R, KissenLogic } from './logic.ts';

const STEP = 1 / 60;

function game(count: 2 | 4 = 2) {
  const slots = ([1, 2, 3, 4] as const).slice(0, count);
  const logic = new KissenLogic(slots, createMinigameRng(6), 40_000);
  const [who, other] = logic.sleepers;
  if (!who || !other) throw new Error('Spieler fehlen');
  return { logic, who, other };
}

function run(logic: KissenLogic, seconds: number) {
  const events = [];
  for (let i = 0; i < seconds * 60; i++) events.push(...logic.step(STEP));
  return events;
}

function fight() {
  const all = game();
  while (all.logic.phase !== 'fight') all.logic.step(STEP);
  return all;
}

describe('Kissenburg', () => {
  it('weiter ausholen wirft härter; angetippte Würfe geben keinen Punkt', () => {
    for (const [seconds, points] of [
      [0.02, 0],
      [R.chargeS, R.hitPoints],
    ] as const) {
      const { logic, who, other } = fight();
      Object.assign(who, { x: -1, z: 0, heading: Math.PI / 2 });
      Object.assign(other, { x: 0.4, z: 0 });
      logic.windUp(1);
      run(logic, seconds);
      expect(logic.throwPillow(1)?.type).toBe('throw');
      const events = run(logic, 0.2);
      expect(events).toContainEqual(expect.objectContaining({ type: 'hit', who: other }));
      expect(logic.board.get(1)).toBe(points);
      expect(other.featherUntil).toBeGreaterThan(logic.clock.time);
    }
  });

  it('Rauswurf und Letzter im Bett zählen, danach beginnt eine neue Runde', () => {
    const { logic, who, other } = fight();
    Object.assign(who, { x: R.halfX - 1.4, z: 0, heading: Math.PI / 2 });
    Object.assign(other, { x: R.halfX - 0.2, z: 0 });
    logic.windUp(1);
    run(logic, R.chargeS);
    logic.throwPillow(1);
    const events = run(logic, 0.5);
    expect(events).toContainEqual({ type: 'fall', who: other });
    expect(events).toContainEqual({ type: 'won', who: [who] });
    expect(logic.board.get(1)).toBe(R.hitPoints + R.outPoints + R.winPoints);
    expect(run(logic, R.pauseS + 0.1)).toContainEqual({ type: 'round', round: 2 });
    expect(logic.inBed(other)).toBe(true);
  });

  it('das Bett schrumpft zum Rundenende, Übrige teilen sich den Sieg', () => {
    const { logic } = fight();
    run(logic, R.shrinkFromS - 0.5);
    expect(logic.size).toBe(1);
    run(logic, 3);
    expect(logic.size).toBeLessThan(0.8);
    for (const who of logic.sleepers) Object.assign(who, { x: who.slot - 1.5, z: 0 });
    run(logic, 2);
    expect([logic.board.get(1), logic.board.get(2)]).toEqual([2, 2]);
  });

  it('niemand hält das Kissen ewig hoch', () => {
    const { logic, who } = fight();
    logic.windUp(1);
    const events = run(logic, R.holdS + 0.1);
    expect(events.some((event) => event.type === 'throw')).toBe(true);
    expect(who.chargeAt).toBeNull();
  });
});
