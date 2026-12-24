import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { FORT_RULES as R, FortLogic, type FortEvent } from './logic.ts';

const STEP = 1 / 60;

function game() {
  const logic = new FortLogic([1, 2], createMinigameRng(1), 45_000);
  const [me, other] = logic.forts;
  if (!me || !other) throw new Error('Fort fehlt');
  me.heading = Math.atan2(other.x - me.x, other.z - me.z);
  return { logic, me, other };
}
function wait(logic: FortLogic, seconds: number): FortEvent[] {
  const events: FortEvent[] = [];
  for (let n = 0; n < Math.round(seconds / STEP); n++) events.push(...logic.step(STEP));
  return events;
}
/** Formt so lange, wirft und wartet, bis alles gelandet ist. */
function shoot(logic: FortLogic, seconds: number): FortEvent[] {
  logic.form(1);
  wait(logic, seconds);
  logic.throwBall(1);
  return wait(logic, 3);
}

describe('Schneeball-Fort', () => {
  it('kleine Bälle prallen an der Mauer ab und kosten sie einen Stein', () => {
    const { logic, other } = game();
    const events = shoot(logic, 0.5);
    expect(events.map(({ type }) => type)).toContain('wall');
    expect(other.wall).toBe(R.bricks - 1);
    expect(logic.board.get(1)).toBe(0);
  });

  it('ein Riesenball bricht durch, zählt voll und begräbt', () => {
    const { logic } = game();
    const events = shoot(logic, R.formS + 0.1);
    expect(events.map(({ type }) => type)).toEqual(['crash', 'hit']);
    expect(logic.board.get(1)).toBe(R.maxPoints);
  });

  it('große Bälle fliegen langsamer als kleine', () => {
    const { logic } = game();
    expect(logic.speedFor(1)).toBeLessThan(logic.speedFor(0.3) * 0.7);
    expect(logic.radiusFor(1)).toBeGreaterThan(logic.radiusFor(0.3));
  });

  it('beim Formen steht man still, der Stick dreht nur', () => {
    const { logic, me } = game();
    const { x, z } = me;
    logic.form(1);
    logic.setStick(1, 0, 1);
    wait(logic, 0.4);
    expect([me.x, me.z]).toEqual([x, z]);
    expect(me.heading).toBeCloseTo(0);
    logic.stopForming(1);
    wait(logic, 0.2);
    expect(me.z).toBeGreaterThan(z);
    expect(me.held).toBeGreaterThan(0.2);
  });

  it('zu kurz geformt ist nur Pulver', () => {
    const { logic } = game();
    logic.form(1);
    wait(logic, 0.1);
    expect(logic.throwBall(1)?.type).toBe('puff');
    expect(logic.balls).toHaveLength(0);
  });
});
