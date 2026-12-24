import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { HEISSLUFT_RULES as R, HeissluftLogic, type LuftEvent } from './logic.ts';

const STEP = 1 / 60;

/** Ruhiger Himmel: Böe erst sehr spät, Vögel nur von Hand. */
function game() {
  const logic = new HeissluftLogic([1, 2], createMinigameRng(2), 40_000);
  const me = logic.balloon(1);
  if (!me) throw new Error('Platz fehlt');
  logic.gust = { way: 1, from: 90, until: 91 };
  return { logic, me };
}
function wait(logic: HeissluftLogic, seconds: number, hold?: () => void) {
  const events: LuftEvent[] = [];
  const until = logic.clock.time + seconds;
  while (logic.clock.time < until - 1e-9) {
    hold?.();
    events.push(...logic.step(STEP));
  }
  return events;
}

describe('Heißluft-Korridor', () => {
  it('der Brenner hebt träge, ohne ihn sinkt der Ballon', () => {
    const { logic, me } = game();
    logic.burn(1, true);
    wait(logic, 0.1);
    const after = me.y;
    wait(logic, 0.9);
    expect(me.y - after).toBeGreaterThan((after - 3.6) * 5);
    logic.burn(1, false);
    wait(logic, 1.5);
    expect(me.vy).toBeLessThan(-1);
  });

  it('im Band zählt es, in der Mitte doppelt, außerhalb nicht', () => {
    const score = (off: number) => {
      const { logic, me } = game();
      wait(logic, 2, () => {
        me.y = logic.middle + off;
        me.vy = 0;
      });
      return logic.board.get(1);
    };
    expect(score(0)).toBeGreaterThanOrEqual(2 * R.perS * 2 - 2);
    expect(score(1.1)).toBeLessThanOrEqual(R.perS * 2);
    expect(score(1.1)).toBeGreaterThan(3);
    expect(score(2.4)).toBe(0);
  });

  it('eine Böe kündigt sich an und schiebt alle', () => {
    const { logic, me } = game();
    logic.gust = { way: 1, from: R.gustNoticeS + 0.2, until: R.gustNoticeS + 0.2 + R.gustS };
    expect(wait(logic, 0.3)).toContainEqual({ type: 'gust' });
    me.y = 4;
    me.vy = 0;
    wait(logic, R.gustNoticeS + R.gustS - 0.1, () => {
      if (logic.clock.time < logic.gust.from) me.y = 4;
    });
    expect(me.vy).toBeGreaterThan(-1);
  });

  it('ein Vogel kostet Punkte und löscht kurz den Brenner', () => {
    const { logic, me } = game();
    wait(logic, 0.7);
    me.miles = 20;
    logic.burn(1, true);
    logic.birds.push({ id: 99, x: me.x - 0.5, y: me.y });
    expect(wait(logic, STEP)).toContainEqual({ type: 'scare', slot: 1 });
    expect(logic.board.get(1)).toBeLessThanOrEqual(20 - R.birdCost + 1);
    const { vy } = me;
    wait(logic, 0.3);
    expect(me.vy).toBeLessThan(vy);
  });
});
