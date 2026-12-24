import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { JONGLIER_RULES as R, JonglierLogic, type JonglierEvent } from './logic.ts';

const STEP = 1 / 60;

function game() {
  const logic = new JonglierLogic([1, 2], createMinigameRng(9), 45_000);
  const me = logic.juggler(1);
  if (!me) throw new Error('Jongleur fehlt');
  return { logic, me };
}
function run(logic: JonglierLogic, seconds: number): JonglierEvent[] {
  return Array.from({ length: Math.round(seconds / STEP) }, () => logic.step(STEP)).flat();
}
/** Rechnet bis zur nächsten Landung von Platz 1 und liefert, was da kommt. */
function nextLanding(logic: JonglierLogic) {
  for (let n = 0; n < 900; n++) {
    // Der Ausgleich für die Leitung ist am Anfang für alle gleich.
    const now = logic.clock.time - logic.lag.of(1);
    const flyer = logic.juggler(1)?.flyers.find(({ landsAt }) => Math.abs(landsAt - now) < STEP);
    if (flyer) return flyer;
    logic.step(STEP);
  }
  throw new Error('Nichts fliegt');
}

describe('Jonglier-Robo', () => {
  it('pünktlich gefangen zählt extra, und der Ball fliegt zur anderen Hand', () => {
    const { logic } = game();
    const flyer = nextLanding(logic);
    const { hand } = flyer;
    expect(logic.grab(1, hand)).toMatchObject({ type: 'catch', points: 2, perfect: true });
    expect(flyer).toMatchObject({ from: hand, hand: hand === 0 ? 1 : 0 });
    expect(logic.board.get(1)).toBe(2);
  });

  it('ins Leere gegriffen klemmt die Hand kurz, die andere nicht', () => {
    const { logic, me } = game();
    run(logic, 0.5);
    expect(logic.grab(1, 0)?.type).toBe('empty');
    expect(logic.grab(1, 0)).toBeNull();
    expect(me.jamUntil[1]).toBe(0);
    run(logic, R.jamS + 0.05);
    expect(logic.grab(1, 0)).not.toBeNull();
  });

  it('wer nichts tut, verliert den Ball und bekommt später einen neuen', () => {
    const { logic, me } = game();
    const events = run(logic, 2.5).filter(({ slot }) => slot === 1);
    expect(events.map(({ type }) => type)).toEqual(['drop']);
    expect(me.flyers).toEqual([]);
    run(logic, R.againS);
    expect(me.flyers).toHaveLength(1);
  });

  it('die Ente kostet Punkte, wenn man sie fängt, sonst nichts', () => {
    const { logic, me } = game();
    logic.board.set(1, 10);
    const now = logic.clock.time;
    const duck = { id: 77, duck: true, from: null, thrownAt: now, landsAt: now } as const;
    me.flyers = [{ ...duck, hand: 1 }];
    expect(logic.grab(1, 1)).toEqual({ type: 'duck', slot: 1, hand: 1 });
    expect(logic.board.get(1)).toBe(10 - R.duckCost);
    expect(me.jamUntil.every((until) => until > now)).toBe(true);
    me.flyers = [{ ...duck, hand: 0 }];
    expect(run(logic, 0.5)).toContainEqual({ type: 'splat', slot: 1, hand: 0 });
    expect(logic.board.get(1)).toBe(10 - R.duckCost);
  });

  it('nach und nach fliegen vier Bälle', () => {
    const { logic } = game();
    expect(logic.wanted).toBe(1);
    run(logic, 31);
    expect(logic.wanted).toBe(4);
  });
});
