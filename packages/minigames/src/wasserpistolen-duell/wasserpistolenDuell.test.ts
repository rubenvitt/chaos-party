import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { DUELL_RULES as R, DuellLogic } from './logic.ts';

const STEP = 1 / 60;
function until(logic: DuellLogic, at: number) {
  const events = [];
  while (logic.clock.time < at) events.push(...logic.step(STEP));
  return events;
}
const real = (logic: DuellLogic) => logic.signals.at(-1) ?? { at: 0, until: 0 };
/** Spiel, dessen erste Runde mindestens eine Finte hat (oder keine). */
function game(withFake: boolean): DuellLogic {
  for (let seed = 1; ; seed++) {
    const logic = new DuellLogic([1, 2], createMinigameRng(seed), 40_000);
    if (logic.signals.length > 1 === withFake) return logic;
  }
}

describe('Wasserpistolen-Duell', () => {
  it('bei LOS zählt der Druck, nicht das Tempo', () => {
    const logic = game(false);
    const { at } = real(logic);
    until(logic, at - 0.3);
    logic.pump(2);
    until(logic, at + 0.1);
    // Schnell, aber fast leer.
    expect(logic.release(2)).toMatchObject({ type: 'shot' });
    const slow = game(false);
    until(slow, at + 0.8 - R.fullS);
    slow.pump(1);
    until(slow, at + 0.8);
    expect(slow.release(1)).toEqual({ type: 'shot', slot: 1, litres: R.litres });
    expect(slow.board.get(1)).toBeGreaterThan(logic.board.get(2));
  });

  it('zu lange gepumpt: Druck entweicht', () => {
    const logic = game(false);
    logic.pump(1);
    const shooter = logic.shooter(1);
    if (!shooter) throw new Error('fehlt');
    until(logic, R.fullS);
    const full = logic.pressure(shooter);
    until(logic, R.fullS + 1);
    expect(full).toBeGreaterThan(0.95);
    expect(logic.pressure(shooter)).toBeLessThan(full - 0.1);
  });

  it('wer bei einer Finte spritzt, ist bis zum Rundenende raus', () => {
    const logic = game(true);
    logic.pump(1);
    until(logic, (logic.signals[0]?.at ?? 0) + 0.2);
    expect(logic.release(1)).toEqual({ type: 'wet', slot: 1 });
    until(logic, real(logic).at + 0.2);
    logic.pump(1);
    expect(logic.shooter(1)?.pumpAt).toBeNull();
    expect(logic.board.get(1)).toBe(0);
  });

  it('ein kurzer Tropfen ist kein Fehlstart, der stärkste Strahl bekommt den Bonus', () => {
    const logic = game(false);
    logic.pump(1);
    until(logic, 0.05);
    expect(logic.release(1)).toBeNull();
    logic.pump(1);
    until(logic, real(logic).at + 0.2);
    logic.release(1);
    const before = logic.board.get(1);
    expect(until(logic, real(logic).until + 0.2)).toContainEqual({ type: 'best', slot: 1 });
    expect(logic.board.get(1) - before).toBe(R.bonus);
  });
});
