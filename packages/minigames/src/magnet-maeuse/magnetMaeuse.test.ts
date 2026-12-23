import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { MAGNET_RULES as R, MagnetLogic } from './logic.ts';

const STEP = 1 / 60;

function game() {
  const logic = new MagnetLogic([1, 2], createMinigameRng(3), 35_000);
  const [me, other] = logic.mice;
  if (!me || !other) throw new Error('Mäuse fehlen');
  return { logic, me, other };
}

/** Klebt der Maus `count` Schrauben an. */
function load(logic: MagnetLogic, slot: 1 | 2, count: number) {
  const free = logic.screws.filter((screw) => screw.owner === null).slice(0, count);
  for (const [seat, screw] of free.entries()) Object.assign(screw, { owner: slot, seat });
  logic.board.set(slot, count);
}

const owned = (logic: MagnetLogic, slot: number) =>
  logic.screws.filter((screw) => screw.owner === slot).length;

describe('Magnet-Mäuse', () => {
  it('nur in Fahrt zieht der Magnet von weitem', () => {
    const { logic, me } = game();
    expect(logic.pullRange(me)).toBe(R.idlePullRadius);
    me.vx = R.dynamoSpeed;
    expect(logic.pullRange(me)).toBe(R.pullRadius);
  });

  it('freie Schrauben in Reichweite fliegen heran und kleben', () => {
    const { logic, me } = game();
    const screw = logic.screws[0];
    if (!screw) throw new Error('keine Schraube');
    Object.assign(me, { x: 0, z: 0 });
    Object.assign(screw, { x: 0.8, z: 0, vx: 0, vz: 0 });
    for (let i = 0; i < 60; i++) logic.step(STEP);
    expect(screw.owner).toBe(1);
    expect(logic.load(1)).toBe(owned(logic, 1));
  });

  it('Abstoßen löst einen Teil der Beute und schiebt die andere Maus weg', () => {
    const { logic, me, other } = game();
    load(logic, 2, 10);
    Object.assign(me, { x: 0, z: 0 });
    Object.assign(other, { x: 1.5, z: 0 });
    const events = logic.pulse(1);
    expect(events[0]).toMatchObject({ type: 'pulse', hit: 1 });
    expect(events[1]).toMatchObject({ type: 'rob', lost: 4 });
    expect(logic.load(2)).toBe(6);
    expect(owned(logic, 2)).toBe(6);
    expect(other.vx).toBeGreaterThan(0);
    // Abklingzeit.
    expect(logic.pulse(1)).toEqual([]);
  });

  it('wer selbst gerade abstößt, verliert nichts', () => {
    const { logic, me, other } = game();
    load(logic, 2, 10);
    Object.assign(me, { x: 0, z: 0 });
    Object.assign(other, { x: 1.5, z: 0 });
    logic.pulse(2);
    logic.pulse(1);
    expect(logic.load(2)).toBe(10);
  });

  it('volle Mäuse fahren langsamer', () => {
    const run = (count: number) => {
      const { logic, me } = game();
      load(logic, 1, count);
      Object.assign(me, { x: -6, z: 0 });
      logic.setStick(1, 1, 0);
      for (let i = 0; i < 60; i++) logic.step(STEP);
      return me.x;
    };
    expect(run(0)).toBeGreaterThan(run(12) + 0.5);
  });

  it('Punktestand und klebende Schrauben stimmen über eine Partie überein', () => {
    const { logic } = game();
    for (let step = 0; !logic.finished; step++) {
      logic.setStick(1, Math.cos(step / 50), Math.sin(step / 37));
      logic.setStick(2, Math.sin(step / 40), Math.cos(step / 29));
      if (step % 170 === 0) logic.pulse(step % 340 === 0 ? 1 : 2);
      logic.step(STEP);
    }
    for (const slot of [1, 2] as const) expect(logic.load(slot)).toBe(owned(logic, slot));
    expect(logic.load(1) + logic.load(2)).toBeGreaterThan(5);
  });
});
