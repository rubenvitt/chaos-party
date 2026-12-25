import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { createWalker } from './movement.ts';
import { keepApart, sidesBanner, SoloRules, type PerRival } from './solo.ts';

class Demo extends SoloRules {
  protected readonly highlightRules = [];
  value<T>(values: PerRival<T>): T {
    return this.perRival(values);
  }
}
const make = (slots: readonly (1 | 2 | 3 | 4)[], solo?: 1 | 2 | 3 | 4) =>
  new Demo(slots, createMinigameRng(1), 45_000, solo);

describe('SoloRules', () => {
  it('teilt in Einzelne und Gruppe; ohne Aufstellung ist der erste Platz allein', () => {
    const logic = make([1, 2, 3, 4], 3);
    expect([logic.solo, logic.rest]).toEqual([3, [1, 2, 4]]);
    expect([logic.isSolo(3), logic.isSolo(1)]).toEqual([true, false]);
    expect(make([2, 4]).solo).toBe(2);
  });

  it('die Summe der Gruppe zählt gegen die Einzelne', () => {
    const logic = make([1, 2, 3], 1);
    expect(logic.winner).toBeNull();
    logic.board.add(1, 5);
    expect(logic.winner).toBe(0);
    logic.board.add(2, 3);
    logic.board.add(3, 3);
    expect(logic.sides).toEqual([5, 6]);
    expect(logic.winner).toBe(1);
    expect(sidesBanner(logic.sides)).toBe('Allein 5, die anderen 6');
  });

  it('Werte richten sich nach der Zahl der Gegner', () => {
    const values = [make([1, 2]), make([1, 2, 3]), make([1, 2, 3, 4])];
    expect(values.map((logic) => logic.value(['einer', 'zwei', 'drei']))).toEqual([
      'einer',
      'zwei',
      'drei',
    ]);
  });
});

describe('keepApart', () => {
  it('trennt Läufer, ohne sie zu betäuben', () => {
    const [a, b] = [createWalker(0, 0), createWalker(0.2, 0)];
    keepApart([a, b], 0.5, { kind: 'circle', radius: 5 });
    expect(b.x - a.x).toBeCloseTo(1);
    expect(b.stunUntil).toBe(0);
  });
});
