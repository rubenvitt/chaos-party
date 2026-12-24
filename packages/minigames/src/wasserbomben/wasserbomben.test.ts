import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { BOMBEN_RULES as R, BombenLogic, type BombenEvent } from './logic.ts';

const STEP = 1 / 60;

/** Enten stehen still; nur `count` davon schwimmen genau vor Platz 1. */
function game(count = 0) {
  const logic = new BombenLogic([1, 2], createMinigameRng(2), 40_000);
  const me = logic.filler(1);
  if (!me) throw new Error('Platz fehlt');
  logic.swim = 0;
  logic.turnAt = 99;
  me.burstAt = 1.1;
  for (const [index, duck] of logic.ducks.entries()) {
    duck.golden = false;
    duck.angle = me.angle + (index < count ? index * 0.1 : Math.PI);
  }
  return { logic, me };
}
function wait(logic: BombenLogic, seconds: number) {
  const events: BombenEvent[] = [];
  const until = logic.clock.time + seconds;
  while (logic.clock.time < until - 1e-9) events.push(...logic.step(STEP));
  return events;
}
function shoot(logic: BombenLogic, holdS: number) {
  logic.fill(1);
  wait(logic, holdS);
  const thrown = logic.release(1);
  return { thrown, events: wait(logic, R.flightS + 0.05) };
}

describe('Wasserbomben-Füllen', () => {
  it('größere Ballons zählen mehr und spritzen weiter', () => {
    const small = game(1);
    shoot(small.logic, 0.35);
    const big = game(1);
    shoot(big.logic, 1.35);
    expect(big.logic.board.get(1)).toBeGreaterThan(small.logic.board.get(1) + 2);
    expect(big.logic.reach(0.9)).toBeGreaterThan(big.logic.reach(0.2) * 1.8);
  });

  it('ein großer Ballon trifft mehrere Enten, die goldene zählt doppelt', () => {
    const { logic } = game(3);
    const [duck] = logic.ducks;
    if (duck) duck.golden = true;
    const hits = shoot(logic, 1.2).events.filter(({ type }) => type === 'hit');
    expect(hits).toHaveLength(3);
    expect(hits[0]?.points).toBe((hits[1]?.points ?? 0) * R.golden);
  });

  it('getroffene Enten tauchen ab und sind so lange sicher', () => {
    const { logic } = game(1);
    shoot(logic, 0.6);
    const score = logic.board.get(1);
    expect(score).toBeGreaterThan(0);
    expect(shoot(logic, 0.6).events.some(({ type }) => type === 'hit')).toBe(false);
    expect(logic.board.get(1)).toBe(score);
  });

  it('zu lange gefüllt platzt er, zu kurz gedrückt fliegt nichts', () => {
    const { logic, me } = game(1);
    logic.fill(1);
    expect(wait(logic, 1.2 * R.fillS)).toContainEqual({ type: 'burst', slot: 1 });
    logic.fill(1);
    expect(me.since).toBeNull();
    const quick = game(1);
    expect(shoot(quick.logic, 0.05).thrown).toEqual({ type: 'pfft', slot: 1 });
  });

  it('die Enten kehren mit Ansage um', () => {
    const { logic } = game();
    logic.swim = 0.5;
    logic.turnAt = 2;
    expect(wait(logic, 1.5)).toEqual([{ type: 'turn' }]);
    expect(logic.turning).toBe(true);
    wait(logic, 0.6);
    expect(logic.swim).toBeLessThan(0);
  });
});
