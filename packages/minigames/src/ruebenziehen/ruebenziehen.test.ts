import { SIGNAL_GRACE_S } from '@chaos-party/minigame-kit';
import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { RUEBEN_RULES as R, RuebenLogic, type Hand } from './logic.ts';

const STEP = 1 / 60;

/** Rübe von Platz 1 bleibt ruhig, außer `tugAt` ist gesetzt. */
function game(tugAt = 99) {
  const logic = new RuebenLogic([1, 2], createMinigameRng(2), 40_000);
  const me = logic.puller(1);
  if (!me) throw new Error('Platz fehlt');
  me.tug = { id: 0, from: tugAt, until: tugAt + 1 };
  return { logic, me };
}
function wait(logic: RuebenLogic, seconds: number) {
  const until = logic.clock.time + seconds;
  while (logic.clock.time < until - 1e-9) logic.step(STEP);
}
function pull(
  logic: RuebenLogic,
  times: number,
  every: number,
  hands: readonly Hand[] = ['a', 'b'],
) {
  for (let n = 0; n < times; n++) {
    logic.pull(1, hands[n % hands.length] ?? 'a');
    wait(logic, every);
  }
}

describe('Rübenziehen', () => {
  it('im Wechsel und mit ganzem Zug kommt sie heraus, Hämmern bringt kaum etwas', () => {
    const clean = game();
    pull(clean.logic, 10, R.pullS + STEP);
    const hammer = game();
    pull(hammer.logic, 26, 0.08);
    expect(clean.me.height).toBeGreaterThan(40);
    expect(hammer.me.height).toBeLessThan(clean.me.height / 2);
  });

  it('zweimal dieselbe Hand rutscht ab und kostet den Griff', () => {
    const { logic, me } = game();
    pull(logic, 4, 0.22);
    expect(me.grip).toBeGreaterThan(2);
    expect(logic.pull(1, 'b')).toEqual({ type: 'slip', slot: 1 });
    expect(me.grip).toBe(0);
  });

  it('wer zieht, während sie zurückzieht, fällt um und verliert Höhe', () => {
    const { logic, me } = game(1);
    me.height = 60;
    wait(logic, 0.5);
    expect(logic.mood(me)).toBe('warnt');
    wait(logic, 0.5 + SIGNAL_GRACE_S + 0.05);
    expect(logic.mood(me)).toBe('zieht');
    expect(logic.pull(1, 'a')).toEqual({ type: 'fall', slot: 1 });
    expect(me.height).toBe(60 - R.slide);
    expect(logic.pull(1, 'b')).toBeNull();
  });

  it('kurz nach dem Ruck verzeiht sie den letzten Zug noch', () => {
    const { logic } = game(1);
    wait(logic, 1 + SIGNAL_GRACE_S - 0.05);
    expect(logic.pull(1, 'a')?.type).toBe('pull');
  });

  it('die dritte Rübe beendet das Rennen', () => {
    const { logic, me } = game();
    me.turnip = 2;
    me.height = R.sizes[2] - 1;
    wait(logic, 0.5);
    expect(logic.pull(1, 'a')).toEqual({ type: 'done', slot: 1 });
    expect(logic.finished).toBe(true);
    expect(logic.board.get(1)).toBe(R.sizes.reduce((sum, size) => sum + size, 0));
  });
});
