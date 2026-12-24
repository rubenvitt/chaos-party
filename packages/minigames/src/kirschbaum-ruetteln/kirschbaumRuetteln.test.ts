import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { KIRSCH_RULES as R, KirschLogic, type Cherry } from './logic.ts';

const STEP = 1 / 60;

function game(slots: readonly (1 | 2 | 3 | 4)[] = [1, 2]) {
  const logic = new KirschLogic(slots, createMinigameRng(12), 35_000);
  const me = logic.picker(1);
  if (!me) throw new Error('Slot 1 fehlt');
  /** Kirsche knapp über der Schüsselkante, `dx` neben der Mitte. */
  const drop = (dx: number, from: 1 | 2 = 1): Cherry => {
    const id = 900 + logic.cherries.length;
    const cherry = { id, from, x: me.x + dx, z: R.bowlZ + 0.05, vx: 0, vz: -4 };
    logic.cherries.push(cherry);
    return cherry;
  };
  return { logic, me, drop };
}

describe('Kirschbaum-Rütteln', () => {
  it('Rütteln löst genau die reifen Kirschen, danach ist der Ast leer', () => {
    const { logic, me } = game();
    me.ripe = 4.6;
    expect(logic.shake(1)).toMatchObject({ type: 'shake', count: 4 });
    expect(logic.cherries).toHaveLength(4);
    expect(me.ripe).toBeCloseTo(0.6);
    expect(logic.shake(1)).toBeNull();
    for (let i = 0; i < 20 * 60; i++) logic.step(STEP);
    expect(me.ripe).toBe(R.maxRipe);
  });

  it('ausgestreckt fängt die Schüssel breiter, beim Rütteln nicht', () => {
    const { logic, me, drop } = game();
    const dx = (R.narrow + R.wide) / 2;
    const missed = drop(dx);
    logic.step(STEP);
    expect(logic.bowl(1)).toBe(0);
    logic.cherries.splice(logic.cherries.indexOf(missed), 1);
    logic.setReaching(1, true);
    drop(dx, 2);
    logic.step(STEP);
    expect(logic.bowl(1)).toBe(1);
    expect(logic.tally.get(1, 'fremd')).toBe(1);
    logic.shake(1);
    expect(logic.reach(me)).toBe(R.narrow);
  });

  it('zu lange ausgestreckt schwappt sie; loslassen richtet sie auf', () => {
    const { logic, me } = game();
    logic.board.set(1, 10);
    logic.setReaching(1, true);
    let spills = 0;
    for (let i = 0; i < 2.5 * 60; i++) {
      spills += logic.step(STEP).filter((event) => event.type === 'spill').length;
    }
    expect(spills).toBeGreaterThan(1);
    expect(logic.bowl(1)).toBe(10 - spills);
    logic.setReaching(1, false);
    for (let i = 0; i < 60; i++) logic.step(STEP);
    expect(me.tilt).toBe(0);
  });

  it('eine volle Schüssel kippt schneller als eine leere', () => {
    const tilt = (content: number) => {
      const { logic, me } = game();
      logic.board.set(1, content);
      logic.setReaching(1, true);
      for (let i = 0; i < 30; i++) logic.step(STEP);
      return me.tilt;
    };
    expect(tilt(20)).toBeGreaterThan(tilt(0) * 1.5);
  });

  it('Nachbarbahnen sind gespiegelt: kein Platz hat bessere Karten', () => {
    const { logic } = game([1, 2, 3, 4]);
    const lanes = logic.pickers.length;
    const offset = (row: number, lane: number) =>
      (logic.roots[row * lanes + lane]?.x ?? 0) - (logic.pickers[lane]?.x ?? 0);
    for (const row of [0, 1, 2]) {
      for (const lane of [1, 2, 3]) {
        expect(offset(row, lane)).toBeCloseTo(-offset(row, lane - 1));
      }
    }
  });

  it('Kirschen bleiben auf dem Hang und verschwinden unten', () => {
    const { logic } = game([1, 2, 3, 4]);
    while (!logic.finished) {
      for (const slot of [1, 2, 3, 4] as const) logic.shake(slot);
      logic.step(STEP);
      for (const cherry of logic.cherries) {
        expect(Math.abs(cherry.x)).toBeLessThanOrEqual(logic.halfX + 0.6);
        expect(cherry.z).toBeGreaterThan(R.endZ);
      }
    }
  });
});
