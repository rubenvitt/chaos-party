import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { ernte, STEG_RULES as R, StegLogic, type Jetty, type StegEvent } from './logic.ts';

const STEP = 1 / 60;
const make = () => new StegLogic([1, 2, 3], createMinigameRng(3), 50_000);
function jetty(logic: StegLogic, slot: 1 | 2 | 3 = 1): Jetty {
  const found = logic.jetty(slot);
  if (!found) throw new Error('kein Steg');
  return found;
}
function run(logic: StegLogic, seconds: number, act?: () => unknown): StegEvent[] {
  const events: StegEvent[] = [];
  for (let n = 0; n < seconds * 60; n++) {
    act?.();
    events.push(...logic.step(STEP));
  }
  return events;
}

describe('Wackelsteg', () => {
  it('geerntet wird nach einer Pause, viele Kürbisse zählen überproportional', () => {
    const logic = make();
    for (let n = 0; n < 3; n++) run(logic, R.waitS + 0.02, () => logic.add(1));
    const n = jetty(logic).pumpkins;
    expect(n).toBeGreaterThanOrEqual(3);
    run(logic, R.harvestS + 0.1);
    expect(logic.board.get(1)).toBe(ernte(n));
    expect(jetty(logic).pumpkins).toBe(0);
  });

  it('wer ohne Pause stapelt, bricht ein und stößt die Nachbarn an', () => {
    const logic = make();
    const events: StegEvent[] = [];
    while (!events.some(({ type }) => type === 'break')) {
      logic.add(1);
      events.push(...logic.step(STEP));
    }
    expect(logic.board.get(1)).toBe(0);
    expect(jetty(logic).brokenUntil).toBeGreaterThan(0);
    expect(jetty(logic, 2).rate).toBeGreaterThan(R.wave * 0.8);
    expect(jetty(logic, 3).rate).toBe(0);
  });

  it('die Vorhersage für Bots trifft den tiefsten Punkt', () => {
    const logic = make();
    logic.add(1);
    const guess = logic.deepest(jetty(logic), 0);
    let deep = 0;
    run(logic, 1.2, () => {
      deep = Math.max(deep, jetty(logic).dip);
    });
    expect(Math.abs(deep - guess)).toBeLessThan(0.05);
  });

  it('die Ente fliegt angekündigt zum vollsten Steg', () => {
    const logic = make();
    const feed = () => {
      const { pumpkins, lastAt } = jetty(logic, 2);
      if (pumpkins < 2 || (logic.clock.time > lastAt + 2 && pumpkins < 5)) logic.add(2);
    };
    while (!logic.duck) run(logic, STEP, feed);
    expect(logic.duck.to).toBe(2);
    expect(logic.duck.landsAt - logic.clock.time).toBeCloseTo(R.duckWarnS, 1);
    expect(run(logic, R.duckWarnS + 0.1).some(({ type }) => type === 'duck')).toBe(true);
  });
});
