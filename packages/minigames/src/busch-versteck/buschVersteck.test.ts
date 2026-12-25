import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { BUSH_RULES as R, BushLogic, type Bush } from './logic.ts';

const STEP = 1 / 60;
const make = () => new BushLogic([1, 2, 3, 4], createMinigameRng(3), 45_000, 1);
function run(logic: BushLogic, seconds: number) {
  return Array.from({ length: Math.round(seconds * 60) }, () => logic.step(STEP)).flat();
}
/** Alle Büsche weit weg, nur `bush` steht vor der suchenden Person. */
function before(logic: BushLogic, bush: Bush | undefined): void {
  if (!bush) throw new Error('Busch erwartet');
  for (const other of logic.bushes) Object.assign(other, { x: 6, z: 3 });
  Object.assign(logic.seeker, { x: -4, z: 0 });
  Object.assign(bush, { x: -3.5, z: 0 });
}

describe('Busch-Versteck', () => {
  it('ein Fund bringt Punkte, und das Opfer sitzt in einem neuen Busch', () => {
    const logic = make();
    run(logic, 1.1);
    const bush = logic.bushOf(2);
    before(logic, bush);
    expect(logic.press(1)?.type).toBe('found');
    expect(logic.sides).toEqual([R.found[2], 0]);
    expect(logic.bushOf(2)).toBeDefined();
    expect(logic.bushOf(2)).not.toBe(bush);
  });

  it('im echten Busch sitzt ein Igel, und der piekst', () => {
    const logic = make();
    run(logic, 1.1);
    before(
      logic,
      logic.bushes.find((bush) => bush.owner === null),
    );
    expect(logic.press(1)?.type).toBe('hedgehog');
    expect(logic.seeker.stunUntil).toBeGreaterThan(logic.clock.time + 1);
    expect(logic.press(1)).toBeNull();
  });

  it('jeder Biss raschelt, auch bei echten Büschen', () => {
    const logic = make();
    run(logic, 1.1);
    const bush = logic.bushOf(2);
    const [berry] = logic.berries;
    if (!bush || !berry) throw new Error('Busch und Beere erwartet');
    const had = logic.board.get(2);
    Object.assign(berry, { x: bush.x, z: bush.z, readyAt: 0 });
    logic.step(STEP);
    expect(logic.board.get(2)).toBeGreaterThan(had);
    expect(logic.rustles(bush)).toBe(true);
  });

  it('nur Versteckte stehen so still, dass Vögel kommen', () => {
    const logic = make();
    for (let n = 0; n < 45; n++) {
      run(logic, 0.5);
      for (const bush of logic.bushes)
        if (bush.owner === null) expect(logic.hasBirds(bush)).toBe(false);
    }
    const bush = logic.bushOf(3);
    expect(bush && logic.hasBirds(bush)).toBe(true);
  });
});
