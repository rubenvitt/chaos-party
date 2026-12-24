import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { SAUG_RULES as R, SaugLogic, suction, type Marble } from './logic.ts';

const STEP = 1 / 60;

function game(count: 2 | 4 = 2) {
  const slots = ([1, 2, 3, 4] as const).slice(0, count);
  const logic = new SaugLogic(slots, createMinigameRng(6), 35_000);
  const [who, other] = logic.sweepers;
  if (!who || !other) throw new Error('Spieler fehlen');
  return { logic, who, other };
}

const marble = (gold: boolean, x: number, z: number): Marble => {
  return { id: gold ? 901 : 900, gold, bornAt: 0, x, z, vx: 0, vz: 0 };
};

describe('Saugroboter-Sog', () => {
  it('der Sog wächst zum Maul hin und ist dort stärker als jede Figur', () => {
    expect(suction(R.mouth)).toBe(1);
    expect(suction(3)).toBeLessThan(suction(2));
    expect(suction(R.mouth + R.range)).toBe(0);
    expect(R.pull).toBeGreaterThan(R.speed);
    // In zwei Metern Abstand kommt man noch weg.
    expect(suction(2) * R.pull * R.finaleFactor).toBeLessThan(R.speed * 1.12);
  });

  it('eingesaugt kostet Punkte, danach kommt man wieder heraus', () => {
    const { logic, who } = game();
    logic.board.set(1, 5);
    Object.assign(who, { x: logic.robot.x + 0.8, z: logic.robot.z });
    expect(logic.step(STEP).map((event) => event.type)).toContain('sucked');
    expect(logic.board.get(1)).toBe(5 - R.suckedPoints);
    expect(logic.isOut(who)).toBe(true);
    const types = new Set<string>();
    for (let i = 0; i < R.suckedS * 60 + 5; i++) {
      for (const { type } of logic.step(STEP)) types.add(type);
    }
    expect(types).toContain('spat');
    expect(logic.isOut(who)).toBe(false);
  });

  it('satt warnt er, dann fliegt alles Gefressene wieder heraus', () => {
    const { logic, who, other } = game();
    const { robot } = logic;
    who.outUntil = other.outUntil = 99;
    robot.eaten = [true, ...Array.from({ length: R.full - 1 }, () => false)];
    robot.load = R.full;
    logic.marbles.length = 0;
    expect(logic.step(STEP).map((event) => event.type)).toContain('warn');
    while (robot.mode === 'warn') logic.step(STEP);
    expect(robot.mode).toBe('blow');
    expect(logic.marbles.length).toBeGreaterThanOrEqual(R.full);
    expect(logic.marbles.some((item) => item.gold)).toBe(true);
    expect(robot.eaten).toEqual([]);
    // Beim Pusten drückt es weg statt hin.
    const wind = logic.wind({ x: robot.x + 2, z: robot.z });
    expect(wind.x).toBeGreaterThan(0);
  });

  it('Murmeln zählen 1, goldene 3', () => {
    const { logic, who } = game();
    logic.marbles.push(marble(false, who.x, who.z), marble(true, who.x, who.z));
    logic.step(STEP);
    expect(logic.board.get(1)).toBe(1 + R.goldPoints);
  });

  it('nicht gerettete Murmeln frisst der Roboter', () => {
    const { logic, who, other } = game();
    who.outUntil = other.outUntil = 99;
    logic.marbles.push(marble(false, logic.robot.x + 1.8, logic.robot.z));
    const types = new Set<string>();
    for (let i = 0; i < 90; i++) for (const { type } of logic.step(STEP)) types.add(type);
    expect(types).toContain('eaten');
    expect(logic.robot.load).toBeGreaterThan(0);
  });
});
