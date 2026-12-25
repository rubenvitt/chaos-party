import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { SPOTS, WASCH_RULES as R, WaschLogic } from './logic.ts';

const STEP = 1 / 60;
const make = (seed = 3) => new WaschLogic([1, 2], createMinigameRng(seed), 50_000);

function bay(logic: WaschLogic, slot: 1 | 2 = 1) {
  const found = logic.bay(slot);
  if (!found) throw new Error('Bucht fehlt');
  return found;
}

describe('Spielzeug-Waschstraße', () => {
  it('nur Reiben putzt, Stillhalten nicht', () => {
    const logic = make();
    for (const slot of [1, 2] as const) bay(logic, slot).dirt = SPOTS.map(() => 1);
    for (let n = 0; n < 180; n++) {
      logic.steer(1, Math.sin(n / 4), Math.cos(n / 9));
      logic.step(STEP);
    }
    expect(logic.share(bay(logic))).toBeGreaterThan(0.3);
    expect(logic.share(bay(logic, 2))).toBeLessThan(0.05);
  });

  it('ein blankes Auto bringt am meisten, das Rennauto dreifach', () => {
    for (const racer of [false, true]) {
      const logic = make();
      Object.assign(bay(logic), { dirt: SPOTS.map(() => 0), racer });
      const points = (R.full + R.sparkle) * (racer ? R.racerTimes : 1);
      expect(logic.send(1)).toMatchObject({ type: 'out', clean: true, points });
      // Das nächste rollt erst heran.
      expect(logic.send(1)).toBeNull();
    }
  });

  it('der Hund spritzt alles voll, unter der Plane bleibt es sauber', () => {
    const logic = make();
    for (const slot of [1, 2] as const) bay(logic, slot).dirt = SPOTS.map(() => 0);
    logic.cover(2, true);
    const seen: string[] = [];
    while (!seen.includes('dry')) seen.push(...logic.step(STEP).map(({ type }) => type));
    expect(seen).toEqual(['dog', 'shake', 'splash', 'dry']);
    expect(logic.share(bay(logic))).toBeLessThan(0.8);
    expect(logic.share(bay(logic, 2))).toBe(1);
  });

  it('unter der Plane wird weder geputzt noch abgeschickt', () => {
    const logic = make();
    bay(logic).dirt = SPOTS.map(() => 1);
    logic.cover(1, true);
    for (let n = 0; n < 60; n++) {
      logic.steer(1, Math.sin(n / 4), 0);
      logic.step(STEP);
    }
    expect(logic.share(bay(logic))).toBe(0);
    expect(logic.send(1)).toBeNull();
  });
});
