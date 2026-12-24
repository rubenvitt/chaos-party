import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { KUEHL_RULES as R, KuehlLogic, type KuehlEvent } from './logic.ts';

const STEP = 1 / 60;
const make = (seed = 3) => new KuehlLogic([1, 2, 3], createMinigameRng(seed), 54_000);
/** Läuft bis zum nächsten Ereignis dieser Art. */
function until(logic: KuehlLogic, type: KuehlEvent['type']): KuehlEvent | undefined {
  while (!logic.finished) {
    const found = logic.step(STEP).find((event) => event.type === type);
    if (found) return found;
  }
  return undefined;
}

describe('Kühlschrank-Glück', () => {
  it('teilt den Happen unter allen, die bleiben, der Rest liegt auf dem Teller', () => {
    const logic = make();
    const treat = until(logic, 'treat');
    if (treat?.type !== 'treat') throw new Error('kein Happen');
    const worth = logic.worth(treat.look);
    expect(treat.share).toBe(Math.floor(worth / 3));
    expect(logic.crumbs).toBe(worth % 3);
    for (const slot of [1, 2, 3] as const) expect(logic.bank.pot(slot)).toBe(treat.share);
  });

  it('wer zuerst geht, nimmt die Reste mit; fast gleichzeitig wird geteilt', () => {
    for (const [wait, last] of [
      [0.5, 0],
      [0.05, 2],
    ] as const) {
      const logic = make();
      until(logic, 'treat');
      while (logic.phase !== 'waehlen') logic.step(STEP);
      logic.crumbs = 4;
      const pot = logic.bank.pot(2);
      logic.choose(1, 'gehen');
      for (let n = 0; n < wait * 60; n++) logic.step(STEP);
      logic.choose(2, 'gehen');
      until(logic, 'bed');
      expect(logic.board.get(1)).toBe(pot + 4 - last);
      expect(logic.board.get(2)).toBe(pot + last);
    }
  });

  it('beim zweiten Grummeln verlieren alle, die noch dastehen', () => {
    const logic = make();
    until(logic, 'growl');
    expect(logic.awake).toHaveLength(3);
    while (logic.phase !== 'waehlen') logic.step(STEP);
    const scare = until(logic, 'scare');
    expect(scare?.type === 'scare' && scare.victims).toHaveLength(3);
    expect(logic.board.entries().every(({ score }) => score === 0)).toBe(true);
    until(logic, 'night');
    expect(logic.awake).toHaveLength(3);
    expect(logic.growls).toBe(0);
  });

  it('die Wahl bleibt bis zum Öffnen änderbar, danach nicht', () => {
    const logic = make();
    logic.choose(1, 'gehen');
    logic.choose(1, 'bleiben');
    until(logic, 'treat');
    expect(logic.snacker(1)?.up).toBe(true);
    expect(logic.choose(1, 'gehen')).toBeNull();
  });

  it('klingelt der Wecker, behält jeder, was er in der Hand hat', () => {
    const logic = make();
    while (logic.clock.remainingS > R.chooseS + R.showS) logic.step(STEP);
    const pots = [1, 2, 3].map((slot) => logic.bank.total(slot as 1));
    logic.phase = 'nacht';
    while (!logic.finished) logic.step(STEP);
    for (const [n, total] of pots.entries()) {
      expect(logic.board.get((n + 1) as 1)).toBeGreaterThanOrEqual(total);
    }
  });
});
