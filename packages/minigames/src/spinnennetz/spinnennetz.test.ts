import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { KNOTS, NETZ_RULES as R, NetzLogic, type Fly } from './logic.ts';

const STEP = 1 / 60;
const make = (slots: readonly Slot[] = [1, 2]) =>
  new NetzLogic(slots, createMinigameRng(3), 45_000);

/** Spannt einen Faden zwischen zwei Knoten. */
function span(logic: NetzLogic, slot: Slot, a: number, b: number) {
  const spider = logic.spider(slot);
  if (!spider) throw new Error('fehlt');
  const events = [a, b].map((knot) => {
    Object.assign(spider, KNOTS[knot]);
    return logic.spin(slot);
  });
  return events[1];
}
/** Schickt eine Fliege waagrecht durch die Mitte. */
function send(logic: NetzLogic, bumble: boolean) {
  const now = logic.clock.time;
  const [from, to] = [
    { x: -8, z: -1.5 },
    { x: 8, z: -1.5 },
  ];
  const fly: Fly = { id: 900, from, to, startAt: now, endAt: now + 2, bumble };
  logic.flies.splice(0, logic.flies.length, fly);
  const caught = [];
  for (let t = 0; t < 2.1; t += STEP) {
    caught.push(
      ...logic.step(STEP).filter((event) => event.type === 'caught' && event.fly === fly),
    );
  }
  return caught[0];
}

describe('Spinnennetz', () => {
  it('spannt erst am zweiten Knoten, abseits passiert nichts', () => {
    const logic = make();
    Object.assign(logic.spider(1) ?? {}, { x: 1.5, z: 1.6 });
    expect(logic.spin(1)).toEqual({ type: 'miss' });
    expect(span(logic, 1, 2, 8)).toMatchObject({ type: 'span', cut: [] });
    expect(logic.threads).toHaveLength(1);
  });

  it('ein neuer Faden schneidet fremde durch, eigene nicht', () => {
    const logic = make();
    span(logic, 1, 11, 5);
    expect(span(logic, 1, 2, 8)).toMatchObject({ cut: [] });
    // Quer durch die Mitte: Es reißen beide.
    expect(span(logic, 2, 0, 14)).toMatchObject({
      cut: [
        { a: 11, b: 5 },
        { a: 2, b: 8 },
      ],
    });
    expect(logic.threads.map(({ slot }) => slot)).toEqual([2]);
  });

  it('mehr als vier Fäden gibt es nicht, der älteste fällt', () => {
    const logic = make();
    for (const [a, b] of [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
    ] as const)
      span(logic, 1, a, b);
    expect(logic.threads).toHaveLength(R.maxThreads);
    expect(logic.threads.some(({ a, b }) => a === 0 && b === 1)).toBe(false);
  });

  it('der erste Faden fängt, Hummeln zählen dreifach und reißen ihn', () => {
    const logic = make();
    span(logic, 1, 1, 9);
    span(logic, 2, 3, 7);
    expect(send(logic, false)).toMatchObject({ slot: 1, torn: false });
    expect(send(logic, true)).toMatchObject({ slot: 1, torn: true });
    expect(logic.board.entries()[0]?.score).toBe(1 + R.bumblePoints);
    expect(send(logic, false)).toMatchObject({ slot: 2 });
  });
});
