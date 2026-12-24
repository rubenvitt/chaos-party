import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { gapToLead, pullAlong, RaceRules, squeeze, type Racer } from './course.ts';

class Sprint extends RaceRules {
  protected readonly highlightRules = [];
  readonly course = 10;
  readonly racers: Racer[] = this.slots.map((slot) => ({ slot, distance: 0 }));

  run(...metres: number[]): Slot | null {
    this.clock.tick(1);
    this.racers.forEach((racer, index) => (racer.distance += metres[index] ?? 0));
    return this.settle(this.racers);
  }

  get scores(): number[] {
    return this.board.entries().map(({ score }) => score);
  }
}

const sprint = () => new Sprint([1, 2, 3], createMinigameRng(1), 30_000);

describe('RaceRules', () => {
  it('wertet geschaffte ganze Meter und endet erst im Ziel', () => {
    const race = sprint();
    expect(race.run(3.7, 1, 0)).toBeNull();
    expect(race.scores).toEqual([3, 1, 0]);
    expect(race.finished).toBe(false);
    expect(race.run(7, 1, 0)).toBe(1);
    expect(race.finished).toBe(true);
    expect(race.scores).toEqual([10, 2, 0]);
  });

  it('kommen zwei im selben Schritt an, gewinnt, wer weiter ist', () => {
    const race = sprint();
    expect(race.run(10.1, 10.4, 9.9)).toBe(2);
    expect(race.scores).toEqual([9, 10, 9]);
  });

  it('endet auch nach Zeit, dann ohne Sieger', () => {
    const race = sprint();
    for (let second = 0; second < 30; second++) race.run(0.1);
    expect(race.finished).toBe(true);
    expect(race.winner).toBeNull();
  });
});

describe('gemeinsame Strecke', () => {
  it('zieht nur mit, wer zu weit zurückliegt, und schenkt keine Punkte', () => {
    const race = sprint();
    race.run(8, 5, 1);
    const [, second, third] = race.racers as [Racer, Racer, Racer];
    expect(gapToLead(third, race.racers)).toBe(7);
    expect(pullAlong(second, race.racers, 4)).toBe(false);
    expect(pullAlong(third, race.racers, 4)).toBe(true);
    expect(third.distance).toBe(4);
    race.run();
    expect(race.scores).toEqual([8, 5, 1]);
  });
});

describe('squeeze', () => {
  it('lässt kleine Abstände echt und staucht große', () => {
    expect(squeeze(0.2, 4)).toBeCloseTo(0.2, 2);
    expect(squeeze(100, 4)).toBeCloseTo(4);
    expect(squeeze(-100, 4)).toBeCloseTo(-4);
  });
});
