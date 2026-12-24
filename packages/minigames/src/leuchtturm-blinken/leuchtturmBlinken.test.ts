import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { TURM_RULES as R, TurmLogic, type Sign, type TurmEvent } from './logic.ts';

const STEP = 1 / 60;

function until(logic: TurmLogic, phase: string): TurmEvent[] {
  const events: TurmEvent[] = [];
  while (logic.rounds.phase !== phase && !logic.finished) events.push(...logic.step(STEP));
  return events;
}
const flip = (sign: Sign): Sign => (sign === 'kurz' ? 'lang' : 'kurz');
const give = (logic: TurmLogic, slot: 1 | 2, signs: readonly Sign[]) => {
  for (const sign of signs) logic.answer(slot, sign);
};

describe('Leuchtturm-Blinken', () => {
  it('blinkt jedes gezeigte Zeichen einmal, und die Lösung setzt das Muster fort', () => {
    const logic = new TurmLogic([1, 2], createMinigameRng(4), 60_000);
    for (const { period, shown } of R.rounds) {
      const blinks = until(logic, 'fragen').filter(({ type }) => type === 'blink');
      expect(blinks).toHaveLength(shown);
      for (const [n, sign] of logic.signs.entries()) {
        if (n >= period) expect(sign).toBe(logic.signs[n - period]);
      }
      until(logic, 'loesen');
    }
  });

  it('Antworten zählen erst beim Auflösen, allein richtig doppelt', () => {
    const logic = new TurmLogic([1, 2], createMinigameRng(4), 60_000);
    until(logic, 'fragen');
    give(logic, 1, logic.solution);
    // Boot 2 wagt drei Zeichen, das zweite ist falsch: Danach zählt nichts mehr.
    const [first, second, third] = logic.solution as [Sign, Sign, Sign];
    give(logic, 2, [first, flip(second), third]);
    expect(logic.board.get(1)).toBe(0);
    until(logic, 'loesen');
    expect(logic.board.get(1)).toBe(0);
    until(logic, 'zeigen');
    // Ein Zeichen wussten beide, vier nur Boot 1.
    expect(logic.board.get(1)).toBe(1 + 4 * 2);
    expect(logic.board.get(2)).toBe(Math.max(0, 1 - R.slip));
  });

  it('vor und nach dem Fenster zählt nichts, mehr als fünf Zeichen auch nicht', () => {
    const logic = new TurmLogic([1], createMinigameRng(2), 60_000);
    until(logic, 'zeigen');
    expect(logic.answer(1, 'kurz')).toBeNull();
    until(logic, 'fragen');
    give(logic, 1, logic.solution);
    expect(logic.answer(1, 'kurz')).toBeNull();
  });

  it('falsche Antworten vernebeln Zeichen, die man erschließen kann', () => {
    const logic = new TurmLogic([1, 2], createMinigameRng(9), 60_000);
    until(logic, 'zeigen');
    expect(logic.fogged.size).toBe(0);
    until(logic, 'fragen');
    for (const slot of [1, 2] as const) give(logic, slot, logic.solution.slice(0, 1).map(flip));
    until(logic, 'loesen');
    until(logic, 'zeigen');
    expect(logic.fogged.size).toBe(2);
    expect(Math.min(...logic.fogged)).toBeGreaterThanOrEqual(R.rounds[1].period);
  });

  it('ist ein Boot im Hafen, endet das Spiel nach dieser Runde', () => {
    const logic = new TurmLogic([1, 2], createMinigameRng(3), 60_000);
    logic.board.set(1, R.goal - 1);
    until(logic, 'fragen');
    give(logic, 1, logic.solution);
    until(logic, 'loesen');
    expect(logic.finished).toBe(false);
    until(logic, 'zeigen');
    expect(logic.finished).toBe(true);
  });
});
