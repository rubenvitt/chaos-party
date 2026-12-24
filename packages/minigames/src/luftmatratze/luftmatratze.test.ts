import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { MATRATZE_RULES as R, MatratzeLogic } from './logic.ts';

const STEP = 1 / 60;
const game = (slots: readonly Slot[] = [1]) =>
  new MatratzeLogic(slots, createMinigameRng(3), 35_000);

function wait(logic: MatratzeLogic, seconds: number) {
  const until = logic.clock.time + seconds;
  while (logic.clock.time < until - 1e-9) logic.step(STEP);
}
/** Pumpt `seconds` lang im Abstand `every`; Lecks bleiben zu Testzwecken aus. */
function pump(logic: MatratzeLogic, every: number, seconds: number) {
  const until = logic.clock.time + seconds;
  while (logic.clock.time < until) {
    for (const me of logic.mattresses) me.leakAt = Infinity;
    logic.pump(1);
    wait(logic, every);
  }
}
function withLeak(size: number) {
  const logic = game();
  const me = logic.mattress(1);
  if (!me) throw new Error('Platz fehlt');
  me.air = 50;
  me.leak = { id: 0, spot: 2, size, sealed: 0 };
  return { logic, me };
}

describe('Luftmatratze', () => {
  it('ganze Hübe bringen in derselben Zeit viel mehr Luft als Hämmern', () => {
    const calm = game();
    const hammer = game();
    pump(calm, R.strokeS + STEP, 6);
    pump(hammer, 0.08, 6);
    expect(calm.board.get(1)).toBeGreaterThan(hammer.board.get(1) * 2.5);
  });

  it('ein Leck wächst und lässt Luft ab, bis B es lange genug zuhält', () => {
    const { logic, me } = withLeak(1);
    wait(logic, 1);
    expect(me.leak?.size).toBeCloseTo(1 + R.growPerS, 1);
    expect(me.air).toBeLessThan(45);
    logic.hold(1, true);
    const air = me.air;
    expect(logic.pump(1)).toBeNull();
    wait(logic, 2);
    expect(me.leak).toBeNull();
    expect(me.air).toBe(air);
  });

  it('zu früh losgelassen fängt das Flicken von vorn an', () => {
    const { logic, me } = withLeak(3);
    logic.hold(1, true);
    wait(logic, 0.6);
    expect(me.leak?.sealed).toBeGreaterThan(0.3);
    logic.hold(1, false);
    wait(logic, STEP);
    expect(me.leak?.sealed).toBe(0);
  });

  it('volle Matratzen zählen, die nächste beginnt mit dem Rest', () => {
    const logic = game();
    const me = logic.mattress(1);
    if (!me) throw new Error('Platz fehlt');
    me.air = R.full - 1;
    wait(logic, 0.5);
    expect(logic.pump(1)).toEqual({ type: 'full', slot: 1 });
    expect(me.fulls).toBe(1);
    expect(me.air).toBeCloseTo(R.gain - 1);
    expect(logic.board.get(1)).toBeGreaterThanOrEqual(R.worth);
  });
});
