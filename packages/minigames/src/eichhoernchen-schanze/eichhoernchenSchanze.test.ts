import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { EICHHOERNCHEN_SCHANZE_INFO as INFO } from './info.ts';
import { SCHANZE_RULES as R, SchanzeLogic, type SchanzeEvent } from './logic.ts';

const STEP = 1 / 60;
const LAG = 0.05;

function game() {
  const logic = new SchanzeLogic([1, 2], createMinigameRng(5), INFO.durationMs);
  const [one, two] = logic.jumpers;
  if (!one || !two) throw new Error('Figur fehlt');
  return { logic, one, two };
}

function until(logic: SchanzeLogic, at: number) {
  const events: SchanzeEvent[] = [];
  while (logic.clock.time < at && !logic.finished) events.push(...logic.step(STEP));
  return events;
}

describe('Eichhörnchen-Schanze', () => {
  it('am Fähnchen fliegt man am weitesten, zu früh nur schwach', () => {
    const { logic, one, two } = game();
    until(logic, logic.heat.startAt + 0.5);
    logic.press(2);
    until(logic, logic.heat.flagAt + LAG);
    expect(logic.press(1)).toMatchObject({ type: 'off', grade: 'perfect' });
    expect(one.metres).toBeGreaterThan(R.bestM - 2);
    expect(two.metres).toBe(R.weakM);
    expect(one.landAt - one.offAt).toBeGreaterThan(two.landAt - two.offAt);
  });

  it('ein zweiter Druck genau bei der Landung gibt Haltungsmeter, nur einmal', () => {
    const { logic, one } = game();
    until(logic, logic.heat.flagAt + LAG);
    logic.press(1);
    const metres = logic.board.get(1);
    until(logic, one.landAt + LAG);
    expect(logic.press(1)).toMatchObject({ type: 'posture', grade: 'perfect' });
    expect(logic.board.get(1)).toBe(metres + R.posture.perfect);
    expect(logic.press(1)).toBeNull();
  });

  it('wer nicht springt, plumpst von der Kante', () => {
    const { logic, one } = game();
    const events = until(logic, logic.heat.edgeAt + 0.5);
    expect(events).toContainEqual({ type: 'off', who: one, grade: null });
    expect(logic.board.get(1)).toBe(R.plopM);
  });

  it('das Fähnchen steht rechtzeitig still, Wind verschiebt es, der letzte Sprung zählt doppelt', () => {
    const { logic } = game();
    const heats = [logic.heat];
    while (!logic.finished) {
      const { flagAt } = logic.heat;
      if (logic.clock.time >= flagAt - R.settledS) expect(logic.flagNow()).toBe(flagAt);
      logic.step(STEP);
      if (heats.at(-1) !== logic.heat) heats.push(logic.heat);
    }
    expect(heats).toHaveLength(R.jumps);
    expect(heats.map((heat) => heat.worth)).toEqual([1, 1, 1, 1, 1, R.finalWorth]);
    const windy = [...heats].sort((a, b) => b.wind - a.wind);
    const early = (heat: (typeof heats)[number] | undefined) =>
      (heat?.edgeAt ?? 0) - (heat?.flagAt ?? 0);
    expect(early(windy[0])).toBeGreaterThan(early(windy.at(-1)));
  });

  it('auch der weiteste Flug endet vor dem nächsten Durchgang', () => {
    const far = R.weakM + (R.bestM - R.weakM) * (1 + R.windGain);
    const slowest = R.runS + 0.3 + R.flight.base + far * R.flight.perM;
    expect(slowest).toBeLessThan(R.heatS);
    expect(R.firstS + R.jumps * R.heatS).toBeCloseTo(INFO.durationMs / 1000);
  });
});
