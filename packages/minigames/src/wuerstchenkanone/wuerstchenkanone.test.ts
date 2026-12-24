import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { crateAt } from './bot.ts';
import { KANONE_RULES as R, KanoneLogic, type KanoneEvent } from './logic.ts';

const STEP = 1 / 60;

function game() {
  const logic = new KanoneLogic([1, 2], createMinigameRng(4), 60_000);
  const [me, next] = logic.lanes;
  if (!me || !next) throw new Error('Bahn fehlt');
  me.towerD = 7;
  return { logic, me, next };
}
function shoot(logic: KanoneLogic, deg: number): KanoneEvent[] {
  const lane = logic.lane(1);
  if (lane) lane.deg = deg;
  logic.fire(1);
  const events: KanoneEvent[] = [];
  for (let n = 0; n < 150; n++) events.push(...logic.step(STEP));
  return events;
}
/** Neigung, die diese Kiste trifft. */
function degFor(logic: KanoneLogic, crate: number): number {
  const lane = logic.lane(1);
  if (!lane) throw new Error('Bahn fehlt');
  const degs = Array.from({ length: R.maxDeg }, (_, deg) => deg);
  return degs.find((deg) => crateAt(lane, deg) === crate) ?? -1;
}

describe('Würstchenkanone', () => {
  it('ein Treffer nimmt eine Kiste, unten wackelt es mehr als oben', () => {
    const wobble = (crate: number) => {
      const { logic, me } = game();
      expect(shoot(logic, degFor(logic, crate)).map(({ type }) => type)).toEqual(['hit']);
      expect(logic.board.get(1)).toBe(1);
      expect(me.crates).toBe(R.crates - 1);
      return me.wobble;
    };
    expect(wobble(0)).toBeGreaterThan(wobble(3) + 0.2);
  });

  it('kippt der Turm, zählen alle Kisten, danach kommt ein neuer auf freier Bahn', () => {
    const { logic, me } = game();
    me.wobble = 0.95;
    const events = shoot(logic, degFor(logic, 1));
    expect(events.map(({ type }) => type)).toEqual(['topple', 'tower']);
    expect(logic.board.get(1)).toBe(R.crates);
    expect(me.crates).toBe(R.crates);
    expect(me.piles.every((height) => height === 0)).toBe(true);
  });

  it('liegende Würstchen türmen sich auf und versperren flache Bahnen', () => {
    const { logic, me } = game();
    const low = degFor(logic, 0);
    const cell = Math.floor((me.towerD - R.crateHalf - 0.3) / R.cell);
    me.piles[cell] = R.maxPile;
    me.piles[cell - 1] = R.maxPile;
    expect(crateAt(me, low)).toBe(-1);
    expect(shoot(logic, low).map(({ type }) => type)).toEqual(['pile']);
  });

  it('zu weit geschossen landet beim Nachbarn', () => {
    const { logic, me, next } = game();
    me.crates = 2;
    expect(shoot(logic, 45).map(({ type }) => type)).toEqual(['neighbour']);
    expect(me.piles.some((height) => height > 0)).toBe(false);
    expect(next.piles.some((height) => height > 0)).toBe(true);
  });
});
