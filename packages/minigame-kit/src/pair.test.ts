import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { defaultCrews, DOZE_S, PairRules, type Crews } from './pair.ts';

class Demo extends PairRules {
  protected readonly highlightRules = [];
  touch(slot: Slot, held = false): void {
    this.stir(slot, held);
  }
  pay(side: 0 | 1, points: number, by?: Slot): void {
    this.credit(side, points, by);
  }
}
const make = (slots: readonly Slot[], crews?: Crews) =>
  new Demo(slots, createMinigameRng(1), 45_000, crews);

describe('PairRules', () => {
  it('teilt in zwei Seiten, zu dritt und zu zweit ist jemand allein', () => {
    expect(defaultCrews([1, 2, 3, 4])).toEqual([
      [1, 4],
      [2, 3],
    ]);
    expect(defaultCrews([2, 3, 4])).toEqual([[2], [3, 4]]);
    expect(defaultCrews([1, 2])).toEqual([[1], [2]]);
    const logic = make([1, 2, 3, 4]);
    expect([logic.sideOf(4), logic.partner(4), make([1, 2]).partner(1)]).toEqual([0, 1, null]);
  });

  it('Werte richten sich nach der Größe beider Seiten', () => {
    const values = ['duell', 'allein', 'paar'] as const;
    expect(make([1, 2]).bySize(0, values)).toBe('duell');
    expect(make([1, 2, 3]).bySize(0, values)).toBe('allein');
    expect(make([1, 2, 3]).bySize(1, values)).toBe('paar');
    expect(make([1, 2, 3, 4]).bySize(1, values)).toBe('paar');
  });

  it('wer nichts tut, nickt ein, und die andere Person übernimmt', () => {
    const logic = make([1, 2, 3, 4]);
    logic.clock.tick(DOZE_S - 1);
    logic.touch(4);
    logic.touch(2, true);
    logic.clock.tick(2);
    expect(logic.hands(0)).toEqual([4]);
    logic.clock.tick(DOZE_S);
    expect(logic.hands(1)).toEqual([2]);
    // Schlafen beide, zählen wieder beide.
    expect(logic.hands(0)).toEqual([1, 4]);
    logic.touch(2);
    logic.clock.tick(DOZE_S);
    expect(logic.awake(2)).toBe(false);
  });

  it('Punkte einer Seite werden geteilt, der Rest wechselt sich ab', () => {
    const logic = make([1, 2, 3, 4]);
    logic.pay(0, 3);
    logic.pay(0, 3);
    expect([logic.board.get(1), logic.board.get(4)]).toEqual([3, 3]);
    logic.pay(1, 5, 3);
    expect(logic.sides).toEqual([6, 5]);
    expect(logic.winner).toBe(0);
    logic.pay(1, 1, 2);
    expect(logic.winner).toBeNull();
    expect(logic.sidesText).toBe('Sonne 6, Mond 6');
    expect(make([1, 2, 3]).sidesText).toBe('Allein 0, zu zweit 0');
  });
});
