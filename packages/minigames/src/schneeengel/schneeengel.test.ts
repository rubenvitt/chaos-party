import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { ENGEL_RULES as R, EngelLogic, SNOW } from './logic.ts';

const STEP = 1 / 60;
const make = (slots: readonly Slot[] = [1]) => new EngelLogic(slots, createMinigameRng(3), 40_000);
const run = (logic: EngelLogic, seconds: number) => {
  for (let t = 0; t < seconds; t += STEP) logic.step(STEP);
};

describe('Schneeengel', () => {
  it('unberührter Schnee zählt voll, dieselbe Stelle danach gar nicht', () => {
    const logic = make();
    logic.step(STEP);
    const first = logic.lay(1);
    expect(first).toMatchObject({ type: 'angel', angel: { points: 5 } });
    expect(logic.lay(1)).toBeNull();
    run(logic, R.layS);
    const stomper = logic.stomper(1);
    const at = first?.type === 'angel' ? first.angel : { x: 0, z: 0 };
    expect(stomper).toMatchObject({ x: at.x, z: at.z });
    expect(logic.worth(at)).toBe(0);
  });

  it('wer läuft, macht seinen eigenen Schnee kaputt, und die Zeit heilt ihn', () => {
    const logic = make();
    logic.step(STEP);
    const cell = SNOW.at(logic.stomper(1)?.x ?? 0, logic.stomper(1)?.z ?? 0);
    expect(logic.smooth(cell)).toBe(false);
    logic.setStick(1, 1, 0);
    run(logic, 1);
    expect(logic.rough.filter((until) => until > 0).length).toBeGreaterThan(2);
    logic.setStick(1, 0, 0);
    run(logic, R.healS);
    expect(logic.smooth(cell)).toBe(true);
  });

  it('ein Schauer glättet den Schnee und lässt Engel verschwinden', () => {
    const logic = make();
    logic.step(STEP);
    logic.lay(1);
    const { x = 0, z = 0 } = logic.angels[0] ?? {};
    const shape = { kind: 'circle', x, z, radius: R.flurryRadius } as const;
    // Die Figur steht auf, geht weg, dann schneit es.
    run(logic, R.layS);
    logic.setStick(1, 0, z > 0 ? -1 : 1);
    run(logic, 1.5);
    expect(logic.angels).toHaveLength(1);
    logic.flurries.add('schauer', shape, logic.clock.time, 0.1, 0.3);
    run(logic, 0.3);
    expect(logic.angels).toHaveLength(0);
  });
});
