import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { HEAVY, LIGHT, loadName, roundCount, WAAGE_RULES as R, WaageLogic } from './logic.ts';

const STEP = 1 / 60;

function until(logic: WaageLogic, phase: string): void {
  while (logic.rounds.phase === phase && !logic.finished) logic.step(STEP);
  while (logic.rounds.phase !== phase && !logic.finished) logic.step(STEP);
}
function stand(logic: WaageLogic, places: readonly number[]): void {
  for (const [n, x] of places.entries()) {
    const who = logic.guessers[n];
    if (who) who.x = x;
  }
}

describe('Absurde Waage', () => {
  it('eine Seite ist immer deutlich schwerer, Zahlen und Namen passen in die Zeile', () => {
    for (let seed = 1; seed <= 150; seed++) {
      const logic = new WaageLogic([1, 2], createMinigameRng(seed), 58_000);
      while (!logic.finished) {
        until(logic, 'fragen');
        if (!logic.loads) break;
        expect(Math.exp(Math.abs(logic.tilt))).toBeGreaterThan(1.15);
        const [left, right] = logic.loads.map(loadName);
        expect(`${left ?? ''} oder ${right ?? ''}?`.length).toBeLessThanOrEqual(32);
      }
    }
  });

  it('auch das größte Verhältnis passt in die Zeile', () => {
    for (const big of HEAVY) {
      for (const small of LIGHT) {
        const count = roundCount((big.kg / small.kg) * R.easy * 1.15);
        const heap = loadName({ thing: small, count, kg: 0 });
        expect(`${big.one} oder ${heap}?`.length).toBeLessThanOrEqual(32);
      }
    }
  });

  it('weiter außen gewinnt oder verliert man mehr', () => {
    const logic = new WaageLogic([1, 2, 3, 4], createMinigameRng(3), 58_000);
    until(logic, 'fragen');
    const side = logic.heavier;
    stand(logic, [side * 4.5, side * 1.5, -side * 4.5, 0]);
    until(logic, 'loesen');
    expect(logic.guessers.map(({ stake }) => stake)).toEqual([3, 1, 3, 0]);
    expect(logic.board.get(1)).toBe(3);
    expect(logic.board.get(2)).toBe(1);
    // Unter null geht es nicht.
    expect(logic.board.get(3)).toBe(0);
    until(logic, 'fragen');
    stand(logic, [-logic.heavier * 4.5, 0, 0, 0]);
    until(logic, 'loesen');
    expect(logic.board.get(1)).toBe(0);
  });

  it('wer allein richtig steht, bekommt etwas extra', () => {
    const logic = new WaageLogic([1, 2], createMinigameRng(3), 58_000);
    until(logic, 'fragen');
    stand(logic, [logic.heavier * 3, -logic.heavier * 3]);
    until(logic, 'loesen');
    expect(logic.board.get(1)).toBe(2 + R.alone);
  });
});
