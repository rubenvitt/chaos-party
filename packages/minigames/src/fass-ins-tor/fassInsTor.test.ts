import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { BARREL_RULES as R, BarrelLogic } from './logic.ts';

const STEP = 1 / 60;
// Ohne Aufstellung spielen 1 und 4 gegen 2 und 3.
const make = (seed = 3) => new BarrelLogic([1, 2, 3, 4], createMinigameRng(seed), 45_000);
function run(logic: BarrelLogic, seconds: number) {
  return Array.from({ length: Math.round(seconds * 60) }, () => logic.step(STEP)).flat();
}

/** Person 1 links ans Fass stellen und nach rechts drücken lassen, alle anderen weit weg. */
function pushing(logic: BarrelLogic, z = 0) {
  for (const who of logic.pushers) Object.assign(who, { x: who.side === 0 ? -6 : 6, z: 3.4 });
  Object.assign(logic.barrel, { angle: 0 });
  const me = logic.pusher(1);
  if (!me) throw new Error('Person 1 fehlt');
  Object.assign(me, { x: -R.radius - R.body + 0.02, z });
  logic.setStick(1, 1, 0);
  return me;
}

describe('Fass ins Tor', () => {
  it('schieben rollt das Fass zum Tor der anderen und kostet Schwung', () => {
    const logic = make();
    const me = pushing(logic);
    run(logic, 0.5);
    expect(logic.barrel.x).toBeGreaterThan(0.5);
    expect(me.drive).toBeLessThan(0.4);
    logic.setStick(1, -1, 0);
    run(logic, 1.2);
    expect(me.drive).toBeGreaterThan(0.9);
  });

  it('mit Anlauf schiebt man viel stärker als außer Puste', () => {
    const way = (drive: number) => {
      const logic = make();
      pushing(logic).drive = drive;
      run(logic, 0.3);
      return logic.barrel.x;
    };
    expect(way(1)).toBeGreaterThan(2.5 * way(0));
  });

  it('am Ende gedrückt dreht es sich', () => {
    const [straight, turned] = [0, 0.9].map((z) => {
      const logic = make();
      pushing(logic, z);
      run(logic, 0.4);
      return Math.abs(logic.barrel.angle);
    });
    expect(turned).toBeGreaterThan((straight ?? 0) + 0.15);
  });

  it('Striche und Tor zählen für die Seite, die dorthin schiebt', () => {
    const logic = make();
    Object.assign(logic.barrel, { x: R.marks[0] + 0.01, z: 0, angle: 0 });
    logic.step(STEP);
    expect(logic.sides).toEqual([R.mark, 0]);
    logic.barrel.x = -R.goalX - 0.01;
    expect(logic.step(STEP).map(({ type }) => type)).toContain('goal');
    expect(logic.sides).toEqual([R.mark, R.mark + R.goal[0]]);
    run(logic, R.restS + 0.1);
    expect(Math.abs(logic.barrel.x)).toBeLessThan(R.marks[0] + 0.3);
  });
});
