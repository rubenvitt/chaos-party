import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { SCHNECKE_RULES as R, SchneckeLogic } from './logic.ts';

const STEP = 1 / 60;
const make = (seed = 3) => new SchneckeLogic([1, 2], createMinigameRng(seed), 50_000);

function hide(logic: SchneckeLogic): void {
  while (!logic.hidden && !logic.finished) logic.step(STEP);
}
/** Drückt so viele Sekunden vor dem Auftauchen (Leitung schon eingerechnet). */
function pressAt(logic: SchneckeLogic, slot: 1 | 2, lead: number): void {
  const watcher = logic.watcher(slot);
  if (watcher) watcher.lead = lead;
}

describe('Schnecke im Busch', () => {
  it('neun Büsche passen in die Spielzeit, der Weg hat keine Sprünge', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const logic = make(seed);
      expect(logic.bushes).toHaveLength(9);
      expect(logic.bushes.at(-1)?.leaveAt).toBeLessThan(49);
      let last = logic.snail(0);
      for (let at = STEP; at < 50; at += STEP) {
        const now = logic.snail(at);
        expect(Math.hypot(now.x - last.x, now.z - last.z)).toBeLessThan(0.14);
        last = now;
      }
    }
  });

  it('drinnen wechselt sie ihr Tempo', () => {
    const paces = new Set<number>();
    for (const { enterAt, glints, leaveAt } of make().bushes) {
      expect(enterAt).toBeLessThan(glints[0]);
      expect(glints[0]).toBeLessThan(glints[1]);
      expect(glints[1]).toBeLessThan(leaveAt);
      paces.add(Math.round((leaveAt - enterAt) * 10));
    }
    expect(paces.size).toBeGreaterThan(3);
  });

  it('je knapper vor dem Auftauchen, desto mehr; danach gibt es nichts', () => {
    const logic = make();
    hide(logic);
    pressAt(logic, 1, 0);
    pressAt(logic, 2, R.earlyS / 2);
    while (logic.hidden) logic.step(STEP);
    expect(logic.board.get(1)).toBe(R.points + R.closest);
    expect(logic.board.get(2)).toBe(R.points / 2);
    // Sie ist schon wieder zu sehen: zu spät.
    expect(logic.press(1)).toBeNull();
  });

  it('gedrückt wird je Busch nur einmal', () => {
    const logic = make();
    expect(logic.press(1)).toBeNull();
    hide(logic);
    expect(logic.press(1)).toEqual({ type: 'press', slot: 1 });
    expect(logic.press(1)).toBeNull();
    while (logic.hidden) logic.step(STEP);
    hide(logic);
    expect(logic.watcher(1)?.lead).toBeNull();
  });
});
