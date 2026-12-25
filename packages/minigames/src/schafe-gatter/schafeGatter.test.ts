import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { FLOCK_RULES as R, FlockLogic } from './logic.ts';

const STEP = 1 / 60;
const make = (seed = 3) => new FlockLogic([1, 2, 3, 4], createMinigameRng(seed), 45_000);

function run(logic: FlockLogic, seconds: number) {
  return Array.from({ length: Math.round(seconds * 60) }, () => logic.step(STEP)).flat();
}

/** Nur ein Schaf auf der Wiese, Person 1 steht links daneben. */
function alone(logic: FlockLogic, black = false, x = 0) {
  const [sheep] = logic.sheep;
  const who = logic.shepherd(1);
  if (!sheep || !who) throw new Error('Schaf oder Person fehlt');
  Object.assign(sheep, { x, z: 0, vx: 0, vz: 0, black });
  logic.sheep.splice(0, logic.sheep.length, sheep);
  Object.assign(who, { x: x - 1.5, z: 0 });
  return { sheep, who };
}

describe('Schafe ins Gatter', () => {
  it('ruhig geschoben landet das Schaf im Gatter und zählt für alle', () => {
    const logic = make();
    alone(logic, false, 3);
    logic.setStick(1, 0.6, 0);
    expect(run(logic, 2.5)).toContainEqual(expect.objectContaining({ type: 'home', by: 1 }));
    expect([logic.shared, logic.board.get(1)]).toEqual([1, R.points]);
  });

  it('wer rennt, erschreckt das Schaf und bekommt keinen Weg gutgeschrieben', () => {
    const logic = make();
    const { sheep } = alone(logic);
    logic.setStick(1, 1, 0);
    expect(run(logic, 0.4).some(({ type }) => type === 'scare')).toBe(true);
    expect(sheep.driven.size).toBe(0);
  });

  it('das schwarze Schaf läuft Leuten nach, die langsam gehen', () => {
    const logic = make();
    const { sheep, who } = alone(logic, true);
    Object.assign(who, { x: 2, z: 0 });
    logic.setStick(1, 0.4, 0);
    run(logic, 1);
    expect(sheep.x).toBeGreaterThan(0.5);
    expect([...sheep.driven.keys()]).toEqual([1]);
  });

  it('Rennen am Gatter lässt ein Schaf wieder hinaus', () => {
    const logic = make();
    const { who } = alone(logic, false, -5);
    Object.assign(who, { x: 5, z: 1 });
    logic.penned = 3;
    logic.setStick(1, 0.6, 0);
    expect(run(logic, 0.1).some(({ type }) => type === 'spook')).toBe(false);
    logic.setStick(1, 1, 0);
    expect(run(logic, 0.1).some(({ type }) => type === 'spook')).toBe(true);
    expect(logic.penned).toBe(2);
  });

  it('wer auf den letzten Metern hilft, bekommt nur den kleinen Anteil', () => {
    const logic = make();
    const { sheep, who } = alone(logic, false, 5.2);
    sheep.driven.set(2, 6);
    sheep.driven.set(3, R.helpM / 2);
    sheep.driven.set(4, R.helpM);
    who.x = 4;
    logic.setStick(1, 0.6, 0);
    run(logic, 1.5);
    expect(logic.shared).toBe(1);
    expect([logic.board.get(2), logic.board.get(3), logic.board.get(4)]).toEqual([
      R.points,
      0,
      R.help,
    ]);
  });
});
