import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { LADDER_RULES as R, LadderLogic } from './logic.ts';

const STEP = 1 / 60;
// Ohne Aufstellung spielen 1 und 4 gegen 2 und 3.
const make = (seed = 3) => new LadderLogic([1, 2, 3, 4], createMinigameRng(seed), 45_000);
function run(logic: LadderLogic, seconds: number) {
  return Array.from({ length: Math.round(seconds * 60) }, () => logic.step(STEP)).flat();
}

const both = (logic: LadderLogic, x: number, y: number) => {
  for (const slot of [1, 4] as const) logic.setStick(slot, x, y);
};

describe('Leiter tragen', () => {
  it('die Leiter bleibt gleich lang, egal wer wohin zieht', () => {
    const logic = make();
    const { rod } = logic.ladders[0];
    logic.setStick(1, 1, 0.4);
    logic.setStick(4, -1, 0.2);
    run(logic, 1.5);
    expect(Math.hypot(rod.a.x - rod.b.x, rod.a.z - rod.b.z)).toBeCloseTo(R.length, 1);
  });

  it('quer passt sie nicht in die Gasse, längs schon', () => {
    const way = (angle: 'quer' | 'längs') => {
      const logic = make();
      const { rod } = logic.ladders[0];
      const half = R.length / 2;
      const ends = angle === 'quer' ? [0, half] : [half, 0];
      Object.assign(rod.a, { x: -5.9 - (ends[0] ?? 0), z: -(ends[1] ?? 0) });
      Object.assign(rod.b, { x: -5.9 + (ends[0] ?? 0), z: ends[1] ?? 0 });
      both(logic, 1, 0);
      run(logic, 1.2);
      return (rod.a.x + rod.b.x) / 2;
    };
    expect(way('längs')).toBeGreaterThan(way('quer') + 1.5);
  });

  it('kurz unter der Lampe stehen macht sie heil', () => {
    const logic = make();
    const lamp = logic.lamps[0];
    if (!lamp) throw new Error('keine Lampe');
    const { rod } = logic.ladders[0];
    Object.assign(rod.a, { x: lamp.x, z: lamp.z - R.length / 2 });
    Object.assign(rod.b, { x: lamp.x, z: lamp.z + R.length / 2 });
    const events = run(logic, R.fixS + 0.1);
    expect(events.map(({ type }) => type)).toContain('fixed');
    expect(logic.sides).toEqual([R.worth[0], 0]);
    run(logic, R.growS + 0.1);
    expect(logic.lamps).toHaveLength(R.lamps);
  });

  it('nickt jemand ein, trägt die andere Person allein weiter', () => {
    const logic = make();
    run(logic, 4.5);
    logic.setStick(4, 0, 1);
    const { rod } = logic.ladders[0];
    const from = rod.a.z;
    run(logic, 0.5);
    expect(logic.hands(0)).toEqual([4]);
    expect(rod.a.z).toBeGreaterThan(from + 0.8);
  });
});
