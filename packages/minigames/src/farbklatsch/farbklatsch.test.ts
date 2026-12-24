import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { KLECKS_RULES as R, KlecksLogic, ownerOf, type Splat } from './logic.ts';

const STEP = 1 / 60;
const game = (seed = 6) => new KlecksLogic([1, 2, 3], createMinigameRng(seed), 35_000);

function next(logic: KlecksLogic, fits: (splat: Splat) => boolean = () => true): Splat {
  const old = logic.splat?.id;
  while (!logic.splat || logic.splat.id === old || !fits(logic.splat)) {
    if (logic.finished) throw new Error('kein passender Klecks');
    logic.step(STEP);
  }
  return logic.splat;
}

describe('Farbklatsch', () => {
  it('A nur bei der eigenen Farbe, sonst B; das fremde Zeichen zählt nicht', () => {
    const logic = game();
    const splat = next(logic, (entry) => entry.color === 1 && entry.sign !== 1);
    expect(splat.rule).toBe('farbe');
    expect(logic.answer(1, true)).toMatchObject({ type: 'right', own: true });
    expect(logic.answer(2, false)).toMatchObject({ type: 'right', own: false });
    expect(logic.answer(3, true)).toEqual({ type: 'wrong', slot: 3 });
    expect([1, 2, 3].map((slot) => logic.board.get(slot as 1 | 2 | 3))).toEqual([
      R.own,
      R.other,
      0,
    ]);
  });

  it('jede Person antwortet je Klecks nur einmal', () => {
    const logic = game();
    next(logic);
    logic.answer(1, false);
    expect(logic.answer(1, true)).toBeNull();
  });

  it('eine Serie bringt extra, Schweigen beendet sie', () => {
    const logic = game();
    const bonus = Array.from({ length: R.streak }, () => {
      const own = ownerOf(next(logic)) === 1;
      const event = logic.answer(1, own);
      return event?.type === 'right' && event.bonus;
    });
    expect(bonus).toEqual([false, false, false, false, true]);
    next(logic);
    next(logic);
    expect(logic.painter(1)?.streak).toBe(0);
  });

  it('zum Schluss zählt das Zeichen', () => {
    const logic = game();
    const events = [];
    while (!logic.clock.finale) events.push(...logic.step(STEP));
    expect(events).toContainEqual({ type: 'flip' });
    const splat = next(logic, (entry) => entry.sign === 2 && entry.color !== 2);
    expect(splat.rule).toBe('zeichen');
    expect(logic.answer(2, true)).toMatchObject({ type: 'right', own: true });
  });
});
