import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { GLOCKEN_RULES as R, GlockenLogic, type GlockenEvent } from './logic.ts';

const STEP = 1 / 60;
const LAG = 0.05;

const game = (seed = 3) => new GlockenLogic([1, 2, 3], createMinigameRng(seed), 42_000);

/** Alle läuten ihre Glocken genau; liefert die Ereignisse bis `stops` Halte vorbei sind. */
function play(logic: GlockenLogic, stops: number) {
  const events: GlockenEvent[] = [];
  for (let n = 0; n < stops; n++) {
    const { next } = logic;
    if (!next) break;
    while (logic.clock.time < next.at + LAG) events.push(...logic.step(STEP));
    events.push(...logic.ring(next.owner));
  }
  return events;
}

describe('Glockenspiel-Kette', () => {
  it('jeder Treffer verlängert die Kette, eine lange Kette bringt mehr', () => {
    const logic = game();
    const points = play(logic, R.chain.every + 1).flatMap((event) =>
      event.type === 'ring' ? [event.points] : [],
    );
    expect(points.slice(0, R.chain.every)).toEqual(Array(R.chain.every).fill(R.points.perfect));
    expect(points.at(-1)).toBe(R.points.perfect + 1);
    expect(logic.chain).toBe(R.chain.every + 1);
  });

  it('wer falsch läutet, zahlt, ist kurz gesperrt und reißt die Kette für alle', () => {
    const logic = game();
    play(logic, 3);
    const { next } = logic;
    const wrong = logic.slots.find((slot) => slot !== next?.owner && slot !== logic.lit?.owner);
    if (!wrong) throw new Error('niemand frei');
    logic.board.set(wrong, 5);
    const events = logic.ring(wrong);
    expect(events).toEqual([
      { type: 'wrong', slot: wrong },
      { type: 'break', slot: wrong, length: 3 },
    ]);
    expect(logic.board.get(wrong)).toBe(5 - R.wrong.cost);
    expect(logic.locked(wrong)).toBe(true);
    expect(logic.chain).toBe(0);
  });

  it('eine verpasste Glocke reißt die Kette', () => {
    const logic = game();
    play(logic, 2);
    const owner = logic.next?.owner;
    const events: GlockenEvent[] = [];
    while (logic.chain > 0) events.push(...logic.step(STEP));
    expect(events).toContainEqual({ type: 'break', slot: owner, length: 2 });
  });

  it.each([1, 2, 3, 4, 5])('Seed %i: alle sind gleich oft dran', (seed) => {
    const logic = game(seed);
    const visits = new Map<number, number>();
    while (!logic.finished) {
      for (const event of logic.step(STEP)) {
        if (event.type !== 'land') continue;
        expect(logic.bells[event.stop.bell]).toBe(event.stop.owner);
        visits.set(event.stop.owner, (visits.get(event.stop.owner) ?? 0) + 1);
      }
    }
    expect(new Set(visits.values()).size).toBe(1);
    expect(visits.get(1)).toBeGreaterThan(15);
  });
});
