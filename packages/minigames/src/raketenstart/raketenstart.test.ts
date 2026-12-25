import { createMinigameRng } from '@chaos-party/minigame-sdk';
import type { Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { LAUNCH_RULES as R, LaunchLogic } from './logic.ts';

const STEP = 1 / 60;
const SLOTS: readonly Slot[] = [1, 2, 3, 4];
const make = (seed = 3) => new LaunchLogic(SLOTS, createMinigameRng(seed), 45_000);

function run(logic: LaunchLogic, seconds: number) {
  return Array.from({ length: Math.round(seconds * 60) }, () => logic.step(STEP)).flat();
}

/** So viele Sekunden vor (positiv) oder nach der Zündung. */
const until = (logic: LaunchLogic, before: number) =>
  run(logic, logic.zeroAt - before - logic.clock.time);

const pull = (logic: LaunchLogic, slot: Slot) =>
  logic.press(slot, logic.pilot(slot)?.lever ?? 'a')?.type;

describe('Raketenstart', () => {
  it('je knapper vor dem Start, desto mehr Punkte', () => {
    const points = (before: number) => {
      const logic = make();
      until(logic, before);
      expect(pull(logic, 1)).toBe('pull');
      return logic.board.get(1);
    };
    expect(points(0.02)).toBeGreaterThanOrEqual(R.close);
    expect(points(0.5)).toBeLessThan(points(0.02));
    expect(points(1.2)).toBeLessThan(points(0.5));
  });

  it('jeder rechtzeitige Hebel gibt Schub, wer schläft, fehlt nur', () => {
    const logic = make();
    until(logic, 0.5);
    for (const slot of [1, 2, 3] as const) pull(logic, slot);
    const events = run(logic, 1);
    expect(events).toContainEqual({ type: 'ignite', thrust: 3 * R.thrust, fizzled: false });
    expect(logic.shared).toBe(3 * R.thrust);
  });

  it('kommt eine Person zu spät, verpufft der Schub von allen', () => {
    const logic = make();
    until(logic, 0.5);
    for (const slot of [1, 2, 3] as const) pull(logic, slot);
    until(logic, -(R.late + 0.06));
    expect(pull(logic, 4)).toBe('late');
    expect(run(logic, 0.5)).toContainEqual({ type: 'ignite', thrust: 0, fizzled: true });
    expect(logic.shared).toBe(0);
    // Die eigenen Punkte der anderen bleiben.
    expect(logic.board.get(1)).toBeGreaterThan(0);
  });

  it('der falsche Hebel zählt nichts und lässt sich nicht verbessern', () => {
    const logic = make();
    until(logic, 0.4);
    const lever = logic.pilot(1)?.lever === 'a' ? 'b' : 'a';
    expect(logic.press(1, lever)?.type).toBe('wrong');
    expect(pull(logic, 1)).toBeUndefined();
    expect(logic.board.get(1)).toBe(0);
  });

  it('vor den letzten Schlägen sind die Hebel gesperrt, danach geht es schneller weiter', () => {
    const logic = make();
    until(logic, R.openBeats * logic.beatS + 0.2);
    expect(pull(logic, 1)).toBeUndefined();
    const { beatS } = logic;
    expect(run(logic, 5)).toContainEqual({ type: 'swap' });
    expect(logic.beatS).toBeLessThan(beatS);
    expect(logic.pilots.map(({ seat }) => seat).sort()).toEqual([0, 1, 2, 3]);
  });
});
