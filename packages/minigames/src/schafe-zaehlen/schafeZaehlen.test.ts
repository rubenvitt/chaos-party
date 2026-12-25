import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { HERDS, SCHAFE_RULES as R, SchafeLogic } from './logic.ts';

const STEP = 1 / 60;
const make = (seed = 4) => new SchafeLogic([1, 2], createMinigameRng(seed), 60_000);

function until(logic: SchafeLogic, phase: string): void {
  while (logic.rounds.phase === phase && !logic.finished) logic.step(STEP);
  while (logic.rounds.phase !== phase && !logic.finished) logic.step(STEP);
}
function guess(logic: SchafeLogic, slot: 1 | 2, value: number): void {
  const dial = logic.dial(slot);
  if (dial) dial.value = value;
  logic.lock(slot);
}

describe('Schafe zählen', () => {
  it('die ganze Herde springt über den Zaun, bevor gefragt wird', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const logic = make(seed);
      for (const { sheep, wolves } of HERDS) {
        const jumped: boolean[] = [];
        while (logic.rounds.phase !== 'fragen') {
          for (const event of logic.step(STEP)) {
            if (event.type === 'jump') jumped.push(event.animal.wolf);
          }
        }
        expect(jumped).toHaveLength(logic.herd.length);
        expect(jumped.filter(Boolean)).toHaveLength(wolves);
        expect(logic.sheep).toBeGreaterThanOrEqual(sheep[0]);
        expect(logic.sheep).toBeLessThanOrEqual(sheep[1]);
        until(logic, 'loesen');
        if (!logic.finished) until(logic, 'zeigen');
      }
    }
  });

  it('auf einer Bahn überholt niemand', () => {
    const logic = make();
    until(logic, 'zeigen');
    while (logic.rounds.phase === 'zeigen') {
      for (let lane = 0; lane < R.lanes; lane++) {
        const row = logic.herd
          .filter((animal) => animal.lane === lane)
          .map((animal) => logic.zOf(animal))
          .filter((z) => z !== null);
        expect(row).toEqual([...row].sort((a, b) => a - b));
      }
      logic.step(STEP);
    }
  });

  it('die genaue Zahl bringt am meisten, wer Wölfe mitzählt, liegt daneben', () => {
    const logic = make();
    until(logic, 'fragen');
    const { sheep } = logic;
    guess(logic, 1, sheep);
    guess(logic, 2, logic.herd.length);
    until(logic, 'loesen');
    expect(logic.board.get(1)).toBe(R.points + R.closest);
    const off = (HERDS[0].wolves / sheep) * 100;
    expect(logic.board.get(2)).toBe(Math.round(R.points - off * R.perPercent));
  });

  it('die Zahl steht nur auf dem eigenen Handy und nur solange gefragt wird', () => {
    const logic = make();
    until(logic, 'zeigen');
    expect(logic.secretOf(1)).toBeNull();
    until(logic, 'fragen');
    expect(logic.secretOf(1)?.prompt.length).toBeLessThanOrEqual(24);
    guess(logic, 1, 20);
    expect(JSON.stringify(logic.secretOf(1))).toContain('20 Schafe');
    expect(JSON.stringify(logic.secretOf(2))).not.toContain('20 Schafe');
  });
});
