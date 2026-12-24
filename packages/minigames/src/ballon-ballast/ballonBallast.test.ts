import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { BALLON_RULES as R, BallonLogic, type BallonEvent } from './logic.ts';

const STEP = 1 / 60;
const make = () => new BallonLogic([1, 2], createMinigameRng(3), 48_000);
function run(logic: BallonLogic, seconds: number): BallonEvent[] {
  const events: BallonEvent[] = [];
  for (let n = 0; n < seconds * 60; n++) events.push(...logic.step(STEP));
  return events;
}

describe('Ballon-Ballast', () => {
  it('ohne Säcke steigt er höher und sammelt schneller', () => {
    const logic = make();
    expect(logic.hover(0)).toBeGreaterThan(logic.hover(R.bags));
    expect(logic.rateAt(8)).toBeGreaterThan(3 * logic.rateAt(4));
    logic.drop(1);
    expect(logic.balloon(1)?.bags).toBe(R.bags - 1);
    // Kein Dauerwerfen: Der nächste Sack braucht einen Moment.
    expect(logic.drop(1)).toBeNull();
  });

  it('erst die Landung sichert die Sterne', () => {
    const logic = make();
    // So tief unten kommt die Wolke nicht hin.
    run(logic, 6);
    const pot = logic.bank.pot(1);
    expect(pot).toBeGreaterThan(0);
    expect(logic.board.get(1)).toBe(0);
    logic.land(1);
    const landed = run(logic, 1.5).find(({ type }) => type === 'landed');
    expect(landed).toBeDefined();
    expect(logic.board.get(1)).toBeGreaterThanOrEqual(pot);
  });

  it('die Wolke kündigt sich an, bevor sie absackt', () => {
    const logic = make();
    let warned = Infinity;
    while (!logic.finished) {
      for (const event of logic.step(STEP)) {
        if (event.type === 'warn') warned = logic.clock.time;
        if (event.type !== 'sack') continue;
        expect(logic.clock.time - warned).toBeCloseTo(R.warnS, 1);
      }
    }
    expect(warned).toBeLessThan(Infinity);
  });

  it('wer in der Wolke steckt, verliert den Topf', () => {
    const logic = make();
    run(logic, 3);
    logic.cloud = 0.5;
    const zaps = logic.step(STEP).filter(({ type }) => type === 'zap');
    expect(zaps).toHaveLength(2);
    expect(logic.bank.pot(1)).toBe(0);
    expect(logic.balloon(1)?.state).toBe('geplatzt');
  });

  it('ein fallender Sack drückt den Ballon darunter', () => {
    const logic = make();
    run(logic, 3);
    logic.bank.add(2, 10);
    const below = logic.balloon(2);
    if (!below) throw new Error('kein Ballon');
    const pot = logic.bank.pot(2);
    logic.bags.push({ id: 99, from: 1, x: below.x, h: below.h + 1 });
    const events = run(logic, 0.1);
    expect(events.some(({ type }) => type === 'hit')).toBe(true);
    expect(logic.bank.pot(2)).toBeLessThan(pot);
  });
});
