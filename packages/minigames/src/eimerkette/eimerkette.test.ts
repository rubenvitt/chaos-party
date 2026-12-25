import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { BUCKET_RULES as R, BucketLogic } from './logic.ts';

const STEP = 1 / 60;
// Ohne Aufstellung spielen 1 und 4 gegen 2 und 3.
const make = (seed = 3) => new BucketLogic([1, 2, 3, 4], createMinigameRng(seed), 45_000);
function run(logic: BucketLogic, seconds: number) {
  return Array.from({ length: Math.round(seconds * 60) }, () => logic.step(STEP)).flat();
}

function stand(logic: BucketLogic, slot: 1 | 2 | 3 | 4, x: number, z = 0) {
  const who = logic.carrier(slot);
  if (!who) throw new Error('Person fehlt');
  return Object.assign(who, { x, z });
}

describe('Eimerkette', () => {
  it('am Brunnen füllen, werfen und fangen', () => {
    const logic = make();
    const me = stand(logic, 1, -1.4);
    const mate = stand(logic, 4, -4.2);
    expect(logic.press(1)?.type).toBe('fill');
    expect(logic.press(1)).toBeNull();
    run(logic, R.fillS + 0.05);
    expect(logic.press(1)?.type).toBe('throw');
    expect(me.water).toBe(0);
    expect(run(logic, R.throwS + 0.05)).toContainEqual({ type: 'catch', who: mate });
    expect(mate.water).toBe(1);
  });

  it('läuft die Person weg, landet das Wasser im Gras', () => {
    const logic = make();
    stand(logic, 1, -1.4).water = 1;
    stand(logic, 4, -4.2);
    logic.press(1);
    stand(logic, 4, -6.5, 2);
    expect(run(logic, R.throwS + 0.05).map(({ type }) => type)).toContain('spill');
  });

  it('am eigenen Haus löscht ein voller Eimer mehrere Kerzen, dann brennen sie nach', () => {
    const logic = make();
    stand(logic, 1, -R.house).water = 1;
    logic.press(1);
    expect(logic.sides).toEqual([R.pour[2], 0]);
    expect(logic.burning).toEqual([R.candles - R.pour[2], R.candles]);
    run(logic, R.lightS * 3 + 0.2);
    expect(logic.burning[0]).toBe(R.candles);
  });

  it('ein Loch lässt den Eimer von drüben auslaufen', () => {
    const logic = make();
    const rival = stand(logic, 2, 3);
    stand(logic, 1, 2);
    rival.water = 1;
    expect(logic.press(1)).toEqual({ type: 'poke', who: rival });
    run(logic, 0.5);
    expect(rival.water).toBeLessThan(0.75);
    run(logic, 1.5);
    expect(rival.water).toBe(0);
  });
});
