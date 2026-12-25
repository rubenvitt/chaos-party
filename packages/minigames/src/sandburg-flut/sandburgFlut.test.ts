import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { SAND_RULES as R, SandLogic } from './logic.ts';

const STEP = 1 / 60;
const make = (seed = 3) => new SandLogic([1, 2, 3, 4], createMinigameRng(seed), 45_000);

function run(logic: SandLogic, seconds: number) {
  return Array.from({ length: Math.round(seconds * 60) }, () => logic.step(STEP)).flat();
}

function section(logic: SandLogic, slot: 1 | 2 | 3 | 4, wall: number, wave = 40) {
  const at = logic.section(slot);
  if (!at) throw new Error('Abschnitt fehlt');
  return Object.assign(at, { wall, wave });
}

/** Bis kurz nach dem nächsten Aufprall. */
const crash = (logic: SandLogic) => run(logic, logic.hitAt - logic.clock.time + 0.02);

describe('Sandburg-Flut', () => {
  it('voll bringt am meisten, zu früh nur einen Teil, zu spät gar nichts', () => {
    const sandAfter = (seconds: number) => {
      const logic = make();
      logic.hold(1);
      run(logic, seconds);
      logic.release(1);
      return logic.section(1)?.wall ?? 0;
    };
    expect(sandAfter(R.fillS)).toBe(R.sand.full);
    expect(sandAfter(R.fillS * 0.5)).toBeLessThan(R.sand.full / 2);
    expect(sandAfter(R.fillS * 0.5)).toBeGreaterThan(0);
    expect(sandAfter(R.fillS * R.spillAt + 0.1)).toBe(0);
  });

  it('hält die Mauer, zählt der Turm für alle, und je höher sie ist, desto mehr Punkte', () => {
    const logic = make();
    section(logic, 1, 40 + R.spare * 2);
    section(logic, 2, 41);
    section(logic, 3, 10);
    section(logic, 4, 10);
    const types = crash(logic).filter(({ type }) => type === 'held' || type === 'flood');
    expect(types.map(({ type }) => type)).toEqual(['held', 'held', 'flood', 'flood']);
    expect(logic.shared).toBe(2);
    expect([1, 2, 3].map((slot) => logic.board.get(slot as 1 | 2 | 3))).toEqual([
      R.held + 2,
      R.held,
      0,
    ]);
  });

  it('ein Graben rettet die eigene Mauer und kann eine andere kosten', () => {
    const logic = make();
    section(logic, 1, 25);
    const high = section(logic, 2, 45);
    section(logic, 3, 5);
    section(logic, 4, 5);
    expect(logic.dig(1)?.type).toBe('ditch');
    expect(logic.dig(1)).toBeNull();
    const one = logic.section(1);
    if (!one) throw new Error('Abschnitt fehlt');
    expect(logic.neighbour(one)).toBe(high);
    const held = crash(logic).flatMap((event) => (event.type === 'held' ? [event.at.slot] : []));
    expect(held).toEqual([1]);
    // Der Bonus für eine hohe Mauer entfällt hinter dem Graben.
    expect(logic.board.get(1)).toBe(R.held);
    expect(one.ditch).toBe(false);
  });
});
