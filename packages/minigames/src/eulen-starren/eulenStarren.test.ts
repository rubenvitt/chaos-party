import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { EULEN_RULES as R, EulenLogic } from './logic.ts';

const STEP = 1 / 60;
const game = (seed = 3) => new EulenLogic([1, 2], createMinigameRng(seed), 40_000);
function until(logic: EulenLogic, at: number) {
  const events = [];
  while (logic.clock.time < at) events.push(...logic.step(STEP));
  return events;
}
const real = (logic: EulenLogic) => logic.signals.at(-1) ?? { at: 0, until: 0 };

describe('Eulen-Starren', () => {
  it('beim Blitz zählt, wie lange die Augen schon offen sind', () => {
    // Runde ohne Ablenkung, sonst kämen vorher Tränen.
    let logic = game();
    for (let seed = 1; logic.signals.length > 1; seed++) logic = game(seed);
    const flash = real(logic).until;
    until(logic, flash - 0.6);
    logic.blink(2);
    const events = until(logic, flash + 0.02);
    const points = (slot: number) =>
      events.flatMap((event) =>
        event.type === 'seen' && event.slot === slot ? [event.points] : [],
      );
    expect(points(2)).toEqual([R.worth[0]]);
    expect(points(1)[0]).toBeGreaterThan(R.worth[0]);
  });

  it('geschlossene Augen sehen den Blitz nicht', () => {
    const logic = game();
    const flash = real(logic).until;
    until(logic, flash - 0.2);
    logic.blink(1);
    until(logic, flash + 0.02);
    expect(logic.board.get(1)).toBe(0);
  });

  it('wer nie blinzelt, bekommt Tränen und sieht eine Weile nichts', () => {
    const logic = game();
    expect(until(logic, R.dryS[0] + 0.1)).toContainEqual({ type: 'tears', slot: 1 });
    const starer = logic.starer(1);
    expect(starer && logic.isOpen(starer)).toBe(false);
    expect(logic.blink(1)).toBeNull();
    until(logic, logic.clock.time + R.tearsS);
    expect(starer && logic.isOpen(starer)).toBe(true);
  });

  it('Ablenkungen bringen nichts', () => {
    let logic = game();
    for (let seed = 1; logic.signals.length < 2; seed++) logic = game(seed);
    const events = until(logic, (logic.signals[0]?.until ?? 0) + 0.02);
    expect(events.some((event) => event.type === 'flash')).toBe(true);
    expect(events.some((event) => event.type === 'seen')).toBe(false);
  });
});
