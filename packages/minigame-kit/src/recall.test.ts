import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { BOT_PROFILES } from './bots.ts';
import { drawSequence, drawSome, recallChance, RecallRounds } from './recall.ts';

const PLAN = {
  rounds: 2,
  leadS: 1,
  showS: (round: number) => 2 + round,
  askS: () => 3,
  solveS: 1,
};

describe('RecallRounds', () => {
  it('spielt Zeigen, Fragen, Auflösen je Runde und endet dann', () => {
    const rounds = new RecallRounds(PLAN);
    const log: string[] = [];
    for (let now = 0; now <= 20; now++) {
      const phase = rounds.poll(now);
      if (phase) log.push(`${String(now)} ${phase} ${String(rounds.round)}`);
    }
    expect(log).toEqual([
      '1 zeigen 0',
      '3 fragen 0',
      '6 loesen 0',
      '7 zeigen 1',
      '10 fragen 1',
      '13 loesen 1',
      '14 ende 1',
    ]);
    expect(rounds.last).toBe(true);
  });

  it('haben alle geantwortet, geht es früher weiter, nie später', () => {
    const rounds = new RecallRounds(PLAN);
    rounds.poll(1);
    rounds.poll(3);
    expect(rounds.share(4.5)).toBeCloseTo(0.5);
    rounds.hurry(4, 9);
    expect(rounds.leftS(4)).toBe(2);
    rounds.hurry(4, 0.5);
    expect(rounds.leftS(4)).toBe(0.5);
    expect(rounds.poll(4.5)).toBe('loesen');
    expect(rounds.since(5)).toBe(0.5);
  });
});

describe('Folgen und Auswahl', () => {
  it('wiederholt ein Zeichen höchstens so oft wie erlaubt', () => {
    for (let seed = 1; seed < 30; seed++) {
      const once = drawSequence(['a', 'b'], 12, createMinigameRng(seed)).join('');
      expect(once).not.toMatch(/aa|bb/);
      const twice = drawSequence(['a', 'b'], 12, createMinigameRng(seed), 2).join('');
      expect(twice).not.toMatch(/aaa|bbb/);
    }
  });

  it('zieht verschiedene Dinge, höchstens so viele wie da sind', () => {
    const some = drawSome([1, 2, 3, 4, 5], 3, createMinigameRng(4));
    expect(new Set(some).size).toBe(3);
    expect(drawSome([1, 2], 9, createMinigameRng(1)).sort()).toEqual([1, 2]);
  });
});

describe('recallChance', () => {
  it('sinkt mit der Menge und steigt mit dem Können', () => {
    const { neuling, profi } = BOT_PROFILES;
    for (const load of [2, 4, 6]) {
      expect(recallChance(profi, load)).toBeGreaterThan(recallChance(neuling, load));
      expect(recallChance(profi, load)).toBeGreaterThan(recallChance(profi, load + 1));
    }
  });
});
