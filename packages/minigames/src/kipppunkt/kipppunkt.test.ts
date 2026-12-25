import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { balanceOf, KIPP_RULES as R, KippLogic, ODDITIES } from './logic.ts';

const STEP = 1 / 60;
const make = (seed = 3) => new KippLogic([1, 2], createMinigameRng(seed), 57_000);

function until(logic: KippLogic, phase: string): void {
  while (logic.rounds.phase === phase && !logic.finished) logic.step(STEP);
  while (logic.rounds.phase !== phase && !logic.finished) logic.step(STEP);
}

describe('Kipppunkt', () => {
  it('der Schwerpunkt liegt immer im Bereich des Keils, Eisen verschiebt ihn deutlich', () => {
    for (const oddity of ODDITIES) {
      const balance = balanceOf(oddity);
      expect(Math.abs(balance)).toBeLessThan(R.reach - 0.15);
      if (!oddity.lumps.some(({ iron }) => iron)) continue;
      const wood = { ...oddity, lumps: oddity.lumps.map(({ h, w, x, y }) => ({ h, w, x, y })) };
      expect(Math.abs(balanceOf(wood) - balance)).toBeGreaterThan(0.1);
    }
  });

  it('erst kommen drei Dinge ohne Eisen, kein Ding kommt zweimal', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const logic = make(seed);
      const seen: number[] = [];
      for (let round = 0; round < R.rounds; round++) {
        until(logic, 'fragen');
        seen.push(logic.thing);
        const heavy = logic.oddity?.lumps.some(({ iron }) => iron) ?? false;
        if (round < 3) expect(heavy).toBe(false);
      }
      expect(new Set(seen).size).toBe(R.rounds);
    }
  });

  it('genau unter dem Schwerpunkt gibt es alles, wer nie stoppt, bekommt nichts', () => {
    const logic = make();
    until(logic, 'fragen');
    const tester = logic.tester(1);
    if (tester) tester.stop = logic.balance;
    until(logic, 'loesen');
    expect(logic.board.get(1)).toBe(R.points + R.closest);
    expect(logic.board.get(2)).toBe(0);
    expect(Math.abs(logic.tester(2)?.off ?? 0)).toBeGreaterThan(R.wobble);
  });

  it('gestoppt wird nur einmal, und haben alle gestoppt, geht es gleich weiter', () => {
    const logic = make();
    until(logic, 'fragen');
    expect(logic.stop(1)).toEqual({ type: 'stop', slot: 1 });
    expect(logic.stop(1)).toBeNull();
    logic.stop(2);
    const before = logic.clock.time;
    until(logic, 'loesen');
    expect(logic.clock.time - before).toBeLessThan(R.hurryS + 0.1);
  });
});
