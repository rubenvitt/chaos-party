import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { CoopRules, tierOf } from './coop.ts';

class Demo extends CoopRules {
  protected readonly highlightRules = [];
  protected readonly goals = [
    [2, 4, 6],
    [3, 6, 9],
    [4, 8, 12],
  ] as const;
  shared = 0;
  touch(slot: Slot, held = false) {
    this.stir(slot, held);
  }
}
const make = (slots: readonly Slot[]) => new Demo(slots, createMinigameRng(1), 45_000);

describe('Gemeinsames Ziel (CHAOS-112)', () => {
  it('zählt die Stufe nach den Zielen der Personenzahl', () => {
    expect([1, 2, 4, 9].map((stand) => tierOf(stand, [2, 4, 6]))).toEqual([0, 1, 2, 3]);
    const [two, four] = [make([1, 3]), make([1, 2, 3, 4])];
    for (const game of [two, four]) game.shared = 6;
    expect([two.tier, four.tier]).toEqual([3, 1]);
  });

  it('nennt Stand und nächstes Ziel in höchstens 32 Zeichen', () => {
    const game = make([1, 2, 3]);
    expect(game.sharedText).toBe('Zusammen 0, Stufe 1 bei 3');
    game.shared = 7.6;
    expect(game.sharedText).toBe('Zusammen 7, Stufe 3 bei 9');
    game.shared = 120;
    expect(game.sharedText).toBe('Zusammen 120, alles geschafft!');
    expect(game.sharedText.length).toBeLessThanOrEqual(32);
  });

  it('sinkt der Stand, heißt es halten statt „alles geschafft“', () => {
    class Sinking extends Demo {
      protected override readonly sinks = true;
    }
    const game = new Sinking([1, 2], createMinigameRng(1), 45_000);
    game.shared = 6;
    expect(game.sharedText).toBe('Zusammen 6, haltet Stufe 3!');
    game.shared = 0;
    expect(game.sharedText).toBe('Zusammen 0, Stufe 1 bei 2');
  });

  it('merkt, wer nichts mehr eingibt', () => {
    const game = make([1, 2]);
    game.touch(1, true);
    game.clock.tick(5);
    expect([game.awake(1), game.awake(2)]).toEqual([true, false]);
    game.touch(1);
    game.touch(2);
    expect([game.awake(1), game.awake(2)]).toEqual([true, true]);
  });
});
