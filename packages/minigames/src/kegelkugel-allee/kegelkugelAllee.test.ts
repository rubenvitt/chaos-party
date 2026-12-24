import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { KEGEL_RULES as R, KegelLogic, type Ball } from './logic.ts';

const STEP = 1 / 60;

function game(count: 2 | 4 = 2) {
  const slots = ([1, 2, 3, 4] as const).slice(0, count);
  const logic = new KegelLogic(slots, createMinigameRng(6), 35_000);
  const [who, other] = logic.pins;
  if (!who || !other) throw new Error('Spieler fehlen');
  return { logic, who, other };
}

function ball(big: boolean, x: number, z: number): Ball {
  const { radius, speed } = big ? R.big : R.small;
  return { id: 900, big, radius, speed, bornAt: 0, x, z, jumped: new Set() };
}

describe('Kegelkugel-Allee', () => {
  it('kleine Kugeln überspringt man einmal für Bonuspunkte', () => {
    const { logic, who } = game();
    logic.balls.push(ball(false, who.x, who.z + 0.6));
    expect(logic.hop(1)).toEqual({ type: 'hop' });
    const jumped = [];
    for (let i = 0; i < 20; i++) {
      jumped.push(...logic.step(STEP).filter((event) => event.type === 'jumped'));
    }
    expect(jumped).toHaveLength(1);
    expect(who.hearts).toBe(R.hearts);
    expect(logic.board.get(1)).toBeGreaterThanOrEqual(R.jumpPoints);
  });

  it('über große Kugeln kommt man nicht hinweg', () => {
    const { logic, who } = game();
    logic.balls.push(ball(true, who.x, who.z + 1));
    logic.hop(1);
    expect(logic.step(STEP).map((event) => event.type)).toContain('hit');
    expect(who.hearts).toBe(R.hearts - 1);
  });

  it('nach einem Treffer gibt es Schonzeit, umgekegelt keine Punkte', () => {
    const { logic, who, other } = game();
    logic.balls.push(ball(true, who.x, who.z + 1));
    logic.step(STEP);
    logic.balls.length = 0;
    logic.balls.push(ball(true, who.x, who.z + 1));
    for (let i = 0; i < 30; i++) logic.step(STEP);
    expect(who.hearts).toBe(R.hearts - 1);
    expect(logic.board.get(other.slot)).toBeGreaterThan(logic.board.get(1));
  });

  it('ohne Herzen ist man raus und sammelt nichts mehr', () => {
    const { logic, who } = game();
    Object.assign(who, { hearts: 0 });
    for (let i = 0; i < 60; i++) logic.step(STEP);
    expect(logic.board.get(1)).toBe(0);
    expect(logic.hop(1)).toBeNull();
  });

  it('Kugeln verschwinden hinter der Bahn', () => {
    const { logic } = game();
    const last = ball(false, 4, R.endZ + 0.05);
    logic.balls.push(last);
    expect(logic.step(STEP)).toContainEqual({ type: 'gone', ball: last });
  });
});
