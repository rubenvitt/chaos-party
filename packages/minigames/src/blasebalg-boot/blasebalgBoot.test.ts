import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { BOAT_RULES, BUOYS, BoatLogic, type Boat } from './logic.ts';

const R = BOAT_RULES;
const STEP = 1 / 60;

function make(slots: readonly Slot[] = [1], seed = 3): { logic: BoatLogic; boat: Boat } {
  const logic = new BoatLogic(slots, createMinigameRng(seed), 50_000);
  const boat = logic.boats[0];
  if (!boat) throw new Error('kein Boot');
  return { logic, boat };
}

describe('Blasebalg-Boot', () => {
  it('links pusten dreht nach rechts, rechts pusten nach links, beides zusammen geradeaus', () => {
    const spin = (...sides: ('a' | 'b')[]): number => {
      const { logic, boat } = make();
      for (const side of sides) logic.press(1, side);
      return boat.spin;
    };
    expect(spin('a')).toBeGreaterThan(0);
    expect(spin('b')).toBeLessThan(0);
    expect(spin('a', 'b')).toBeCloseTo(0, 9);
  });

  it('volle Bälge schieben viel stärker als hastiges Drücken', () => {
    const { logic, boat } = make();
    logic.press(1, 'a');
    const full = Math.hypot(boat.vx, boat.vz);
    expect(full).toBeCloseTo(R.puff, 5);
    for (let n = 0; n < 10; n++) logic.step(STEP);
    const before = Math.hypot(boat.vx, boat.vz);
    logic.press(1, 'a');
    expect(Math.hypot(boat.vx, boat.vz) - before).toBeLessThan(full * 0.2);
  });

  it('wer daneben schwimmt, bekommt einen Teil ab', () => {
    const { logic } = make([1, 2]);
    expect(logic.press(1, 'b')).toMatchObject({ type: 'puff', also: [2] });
    const other = logic.boat(2);
    expect(Math.hypot(other?.vx ?? 0, other?.vz ?? 0)).toBeCloseTo(R.puff * R.spill.share, 5);
  });

  it('zählt Bojen der Reihe nach, die zwölfte ist das Ziel', () => {
    const { logic, boat } = make([1, 2]);
    // Eine spätere Boje zählt noch nicht.
    Object.assign(boat, BUOYS[2]);
    logic.step(STEP);
    expect(boat.passed).toBe(0);
    for (let leg = 0; leg < R.legs; leg++) {
      expect(logic.finished).toBe(false);
      Object.assign(boat, BUOYS[leg % BUOYS.length], { vx: 0, vz: 0 });
      logic.step(STEP);
      expect(boat.passed).toBe(leg + 1);
    }
    expect(logic.winner).toBe(1);
    expect(logic.board.get(1)).toBe(R.legs * R.perLeg);
  });
});
