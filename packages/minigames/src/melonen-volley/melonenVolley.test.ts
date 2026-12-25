import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { VOLLEY_RULES as R, VolleyLogic, type Hitter } from './logic.ts';

const STEP = 1 / 60;
// Ohne Aufstellung spielen 1 und 4 gegen 2 und 3.
const make = (seed = 3) => new VolleyLogic([1, 2, 3, 4], createMinigameRng(seed), 45_000);
function run(logic: VolleyLogic, seconds: number) {
  return Array.from({ length: Math.round(seconds * 60) }, () => logic.step(STEP)).flat();
}

function who(logic: VolleyLogic, side: 0 | 1): Hitter {
  const found = logic.hitters.find((hitter) => hitter.side === side);
  if (!found) throw new Error('Seite ohne Spieler');
  return found;
}
/** Jemanden unter die Melone stellen und bis kurz vor die Landung warten. */
function under(logic: VolleyLogic, landsIn: number): Hitter {
  const hitter = who(logic, logic.melon.side);
  run(logic, logic.landsIn - landsIn);
  Object.assign(hitter, logic.melon.to);
  return hitter;
}

describe('Melonen-Volley', () => {
  it('ein Schlag kurz vor der Landung schickt die Melone hinüber', () => {
    const logic = make();
    const { side } = logic.melon;
    const hitter = under(logic, 0.2);
    expect(logic.press(hitter.slot)?.type).toBe('hit');
    expect(logic.melon.side).toBe(1 - side);
    expect(logic.melon.hits).toBe(1);
    expect(logic.board.get(hitter.slot)).toBe(R.hit[2]);
  });

  it('früh getroffen fliegt sie schneller, leidet aber doppelt', () => {
    const logic = make();
    const hitter = under(logic, 0.5);
    expect(logic.press(hitter.slot)?.type).toBe('smash');
    expect(logic.melon.hits).toBe(2);
    expect(logic.melon.flyS).toBe(R.smashFlyS);
  });

  it('eine matschige Melone platzt bei der Person, die sie schlägt', () => {
    const logic = make();
    const { side } = logic.melon;
    logic.melon.hits = logic.melon.firm;
    const hitter = under(logic, 0.2);
    expect(logic.press(hitter.slot)?.type).toBe('burst');
    expect(logic.sides[side === 0 ? 1 : 0]).toBe(R.rally);
  });

  it('mit dem Stick nach hinten bleibt sie auf der eigenen Seite', () => {
    const logic = make();
    const { side } = logic.melon;
    const hitter = under(logic, 0.2);
    logic.setStick(hitter.slot, side === 0 ? -1 : 1, 0);
    expect(logic.press(hitter.slot)?.type).toBe('pass');
    expect(logic.melon.side).toBe(side);
  });

  it('landet sie, punktet die andere Seite', () => {
    const logic = make();
    const { side } = logic.melon;
    for (const hitter of logic.hitters) Object.assign(hitter, { z: 3 });
    run(logic, R.serveS + 0.1);
    expect(logic.sides[side === 0 ? 1 : 0]).toBe(R.rally);
  });
});
