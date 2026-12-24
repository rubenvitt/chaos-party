import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { FLIEGEN_RULES as R, FliegenLogic, fatness, type Insect } from './logic.ts';

const STEP = 1 / 60;

/** Leerer Kuchen mit einem sitzenden Tier in der Mitte. */
function game(fields: Partial<Insect> = {}) {
  const logic = new FliegenLogic([1, 2], createMinigameRng(2), 35_000);
  const insect: Insect = {
    id: 99,
    wasp: false,
    from: { x: 0, z: 0 },
    x: 0,
    z: 0,
    landAt: 0,
    leaveAt: 30,
    fed: 0,
    alarm: 0,
    startledAt: null,
    ...fields,
  };
  logic.insects.push(insect);
  return { logic, insect };
}
function put(logic: FliegenLogic, slot: 1 | 2, x: number, z: number) {
  const swatter = logic.swatter(slot);
  if (swatter) Object.assign(swatter, { x, z });
}
function wait(logic: FliegenLogic, seconds: number) {
  const until = logic.clock.time + seconds;
  while (logic.clock.time < until) logic.step(STEP);
}

describe('Fliegenklatsche', () => {
  it('je länger sie frisst, desto mehr zählt sie', () => {
    const points = [0, R.fatAt[0], R.fatAt[1]].map((fed) => {
      const { logic, insect } = game({ fed });
      put(logic, 1, 0.2, 0);
      expect(R.worth[fatness(insect)]).toBeDefined();
      return logic.swat(1)?.points;
    });
    expect(points).toEqual([...R.worth]);
  });

  it('volles Tempo verscheucht, halber Stick nicht', () => {
    const run = (stick: number) => {
      const { logic, insect } = game();
      put(logic, 1, -2.5, 0);
      logic.setStick(1, stick, 0);
      while ((logic.swatter(1)?.x ?? 0) < -0.4) logic.step(STEP);
      return insect.startledAt !== null || insect.x !== 0;
    };
    expect(run(1)).toBe(true);
    expect(run((R.loudSpeed / R.speed) * 0.95)).toBe(false);
  });

  it('Wespen stechen, danach ist die Klatsche langsam', () => {
    const { logic } = game({ wasp: true });
    put(logic, 1, 0, 0);
    logic.setStick(1, 1, 0);
    expect(logic.swat(1)).toMatchObject({ type: 'sting' });
    const swatter = logic.swatter(1);
    expect(swatter && logic.speedOf(swatter)).toBeCloseTo(R.speed * R.stungFactor);
    wait(logic, R.stungS + 0.1);
    expect(swatter && logic.speedOf(swatter)).toBeCloseTo(R.speed);
  });

  it('wer im selben Augenblick zuhaut, bekommt dieselbe Fliege', () => {
    const { logic } = game();
    put(logic, 1, 0.2, 0);
    put(logic, 2, -0.2, 0);
    expect(logic.swat(1)).toMatchObject({ type: 'swat' });
    wait(logic, 0.08);
    expect(logic.swat(2)).toMatchObject({ type: 'swat', points: 1 });
  });
});
