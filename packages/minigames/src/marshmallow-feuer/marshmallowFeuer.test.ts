import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { GLUT_RULES as R, GlutLogic, type GlutEvent } from './logic.ts';

const STEP = 1 / 60;

function game(...sides: number[]) {
  const logic = new GlutLogic([1, 2], createMinigameRng(2), 40_000);
  const me = logic.griller(1);
  if (!me) throw new Error('Platz fehlt');
  me.readyAt = 0;
  // Stillstand mit Seite 0 über der Glut.
  if (sides.length) me.marshmallow = { id: 0, sides, turn: 0, spin: 0 };
  return { logic, me };
}
function wait(logic: GlutLogic, seconds: number) {
  const events: GlutEvent[] = [];
  const until = logic.clock.time + seconds;
  while (logic.clock.time < until - 1e-9) events.push(...logic.step(STEP));
  return events;
}

describe('Marshmallow-Feuer', () => {
  it('Pusten bräunt nur die Seite unten, ohne Pusten passiert nichts', () => {
    const { logic, me } = game(0, 0, 0, 0);
    wait(logic, 0.5);
    expect(me.marshmallow.sides).toEqual([0, 0, 0, 0]);
    logic.blow(1, true);
    wait(logic, 0.5);
    expect(me.marshmallow.sides[0]).toBeGreaterThan(20);
    expect(me.marshmallow.sides.slice(1)).toEqual([0, 0, 0]);
  });

  it('die Glut glimmt nach dem Loslassen nach', () => {
    const { logic, me } = game(0, 0, 0, 0);
    logic.blow(1, true);
    wait(logic, 0.4);
    logic.blow(1, false);
    const then = me.marshmallow.sides[0] ?? 0;
    wait(logic, 0.5);
    expect(me.marshmallow.sides[0]).toBeGreaterThan(then + 8);
  });

  it('genau goldbraun zählt am meisten, schwarze Seiten kosten', () => {
    const serve = (...sides: number[]) => {
      const { logic } = game(...sides);
      return wait(logic, STEP).find(({ type }) => type === 'serve')?.points ?? 0;
    };
    const P = R.points;
    expect(serve(R.ideal, R.ideal, R.ideal, R.ideal)).toBe(4 * P.perfect + P.allGold);
    expect(serve(62, 62, 62, 62)).toBe(4 * P.gold + P.allGold);
    expect(serve(R.ideal, R.ideal, R.ideal, 110)).toBe(3 * P.perfect + P.burnt);
  });

  it('zu langes Pusten gibt eine Stichflamme', () => {
    const { logic, me } = game(0, 0, 0, 0);
    logic.blow(1, true);
    expect(wait(logic, R.flareAfterS - 0.05).some(({ type }) => type === 'flare')).toBe(false);
    expect(wait(logic, 0.3)).toContainEqual({ type: 'flare', slot: 1 });
    expect(me.heat).toBeGreaterThan(1.5);
  });

  it('alle bekommen dieselben Marshmallows', () => {
    const { logic, me } = game();
    expect(logic.griller(2)?.marshmallow.sides).toEqual(me.marshmallow.sides);
  });
});
