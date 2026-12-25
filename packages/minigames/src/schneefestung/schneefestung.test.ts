import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { segmentX, SNOW_RULES as R, SnowLogic } from './logic.ts';

const STEP = 1 / 60;
const make = () => new SnowLogic([1, 2, 3, 4], createMinigameRng(3), 45_000, 1);
function run(logic: SnowLogic, seconds: number) {
  return Array.from({ length: Math.round(seconds * 60) }, () => logic.step(STEP)).flat();
}
/** Slot 2 wirft genau auf Mauerstück `index`; die Einzelne steht bei `guard`. */
function shoot(logic: SnowLogic, index: number, guard: number) {
  const who = logic.thrower(2);
  if (!who) throw new Error('Werferin erwartet');
  Object.assign(who, { x: segmentX(index), readyAt: 0 });
  logic.guard.x = guard;
  logic.press(2);
  return run(logic, 1.2);
}

describe('Schneefestung', () => {
  it('erst muss die Mauer weg, dann fällt der Hut', () => {
    const logic = make();
    expect(shoot(logic, 0, 5)[0]?.type).toBe('wall');
    expect(logic.snow).toBe(R.snow + 1);
    expect(shoot(logic, 0, 5).map(({ type }) => type)).toEqual(['hat']);
    expect(logic.sides).toEqual([0, R.hat[2]]);
  });

  it('wer im Loch steht, fängt den Ball', () => {
    const logic = make();
    shoot(logic, 0, 5);
    expect(shoot(logic, 0, segmentX(0)).map(({ type }) => type)).toEqual(['catch']);
    expect(logic.sides).toEqual([R.caught[2], 0]);
  });

  it('flicken kostet Schnee, bringt keine Punkte und hält die Arme beschäftigt', () => {
    const logic = make();
    shoot(logic, 0, 5);
    const { snow } = logic;
    logic.guard.x = segmentX(0);
    logic.press(1);
    run(logic, R.patchS + 0.05);
    expect(logic.wall[0]?.bricks).toBe(1);
    expect(logic.snow).toBe(snow - 1);
    expect(logic.sides).toEqual([0, 0]);
  });
});
