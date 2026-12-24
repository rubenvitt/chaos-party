import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { Deck, SignalPlan } from './signal.ts';

const RULES = { real: 'los', fakes: ['a', 'b'], maxFakes: 2, gapS: [0.5, 1] } as const;

describe('SignalPlan', () => {
  it('endet immer mit dem echten Zeichen und bleibt in den Pausen', () => {
    const plan = new SignalPlan<string>(RULES, createMinigameRng(3));
    const lengths = new Set<number>();
    let from = 0;
    for (let n = 0; n < 60; n++) {
      const round = plan.round(from, 0.8);
      lengths.add(round.length);
      expect(round.map((signal) => signal.real)).toEqual(
        round.map((_, index) => index === round.length - 1),
      );
      for (const signal of round) {
        expect(signal.at - from).toBeGreaterThanOrEqual(0.5);
        expect(signal.at - from).toBeLessThanOrEqual(1);
        expect(signal.until - signal.at).toBeCloseTo(0.8);
        from = signal.until;
      }
    }
    expect([...lengths].sort()).toEqual([1, 2, 3]);
  });

  it('zeigt nie dieselbe Finte zweimal hintereinander und zählt fortlaufend', () => {
    const plan = new SignalPlan<string>(RULES, createMinigameRng(8));
    const all = Array.from({ length: 80 }, () => plan.round(0, 1)).flat();
    const fakes = all.filter((signal) => !signal.real).map((signal) => signal.kind);
    expect(fakes.some((kind, index) => kind === fakes[index + 1])).toBe(false);
    expect(all.map((signal) => signal.id)).toEqual(all.map((_, index) => index));
  });
});

describe('Deck', () => {
  it('gibt jede Karte gleich oft aus', () => {
    const deck = new Deck([1, 2, 3], createMinigameRng(5));
    const drawn = Array.from({ length: 30 }, () => deck.draw());
    for (let n = 0; n < 30; n += 3) expect(drawn.slice(n, n + 3).sort()).toEqual([1, 2, 3]);
  });
});
