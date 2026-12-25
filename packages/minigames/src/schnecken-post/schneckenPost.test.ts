import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { BOXES, POST_RULES as R, PostLogic, type Mail } from './logic.ts';

const STEP = 1 / 60;
const make = (seed = 3) => new PostLogic([1, 2], createMinigameRng(seed), 50_000);

const letter = (id: number, stamp: number, snail = false): Mail => ({
  ...{ id, stamp, snail, x: 0, z: 0, heading: 0, restUntil: 0 },
});
/** Leerer Platz: Slot 1 steht in der Mitte, Slot 2 am Rand. */
function clear(seed?: number) {
  const logic = make(seed);
  logic.mail.length = 0;
  const [me, other] = [logic.carriers[0], logic.carriers[1]];
  if (!me || !other) throw new Error('Träger fehlen');
  Object.assign(me, { x: 0, z: 0 });
  Object.assign(other, { x: 0, z: 6.5 });
  return { logic, me };
}

describe('Schnecken-Post', () => {
  it('am passenden Kasten fällt nur Post mit diesem Stempel hinein, die Schnecke zählt mehr', () => {
    const { logic, me } = clear();
    me.stack = [
      { mail: letter(100, 1), since: 0 },
      { mail: letter(101, 2), since: 0 },
      { mail: letter(102, 1, true), since: 0 },
    ];
    Object.assign(me, { x: BOXES[1]?.x, z: BOXES[1]?.z });
    const events = logic.step(STEP);
    expect(events).toContainEqual(expect.objectContaining({ type: 'post', points: 1 + R.snail }));
    expect(me.stack.map(({ mail }) => mail.id)).toEqual([101]);
    expect(logic.board.get(1)).toBe(1 + R.snail);
  });

  it('eine Schnecke rutscht nach einer Weile vom Stapel und liegt wieder da', () => {
    const { logic, me } = clear();
    me.stack = [{ mail: letter(100, 1, true), since: 0 }];
    let slipped = 0;
    while (logic.clock.time < R.slipS + 0.1) {
      slipped += logic.step(STEP).filter(({ type }) => type === 'slip').length;
    }
    expect(slipped).toBe(1);
    expect(me.stack.some(({ mail }) => mail.id === 100)).toBe(false);
    expect(logic.mail.some(({ id }) => id === 100)).toBe(true);
  });

  it('Schnecken kriechen vor dir davon, sind aber langsamer als du', () => {
    const { logic } = clear();
    const snail = letter(100, 1, true);
    snail.x = 1.6;
    logic.mail.push(snail);
    for (let n = 0; n < 30; n++) logic.step(STEP);
    expect(Math.hypot(snail.x, snail.z)).toBeGreaterThan(1.8);
    expect(R.crawl).toBeLessThan(R.walk.speed);
  });

  it('mehr als drei Sendungen passen nicht auf den Stapel', () => {
    const { logic, me } = clear();
    for (let id = 100; id < 105; id++) logic.mail.push(letter(id, 0));
    for (let n = 0; n < 10; n++) logic.step(STEP);
    expect(me.stack).toHaveLength(R.stack);
  });
});
