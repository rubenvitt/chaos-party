import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { BOT_PROFILES, gaussian } from './bots.ts';
import { BeatClock, HIT_WINDOWS, LAG_RULES, LagTrim, gradeOf, pressTime } from './tempo.ts';

/** Anteil genauer Treffer der letzten 30 von 40 Schlägen bei fester Leitung `lagS`. */
function perfectShare(lagS: number, seed: number): number {
  const rng = createMinigameRng(seed);
  const trim = new LagTrim();
  let perfect = 0;
  for (let beat = 0; beat < 40; beat++) {
    const now = beat + lagS + gaussian(rng) * 0.035;
    if (beat >= 10 && gradeOf(trim.offset(1, now, beat)) === 'perfect') perfect++;
    trim.learn(1, now, beat);
  }
  return perfect / 30;
}

const mean = (lagS: number) =>
  Array.from({ length: 20 }, (_, seed) => perfectShare(lagS, seed + 1)).reduce((a, b) => a + b) /
  20;

describe('LagTrim', () => {
  it('gleicht feste Leitungen von 0 bis 150 ms aus', () => {
    for (const lag of [0, 0.05, 0.1, 0.15]) expect(mean(lag), String(lag)).toBeGreaterThan(0.85);
  });

  it('gleicht höchstens `maxS` aus: zu spät bleibt irgendwann zu spät', () => {
    const trim = new LagTrim();
    for (let i = 0; i < 20; i++) trim.learn(1, 0.28, 0);
    expect(trim.of(1)).toBe(LAG_RULES.maxS);
    expect(trim.of(2)).toBe(LAG_RULES.startS);
  });

  it('ein einzelner Ausreißer und weit entfernte Drücke verschieben nichts', () => {
    const trim = new LagTrim();
    trim.learn(1, 0.25, 0);
    expect(trim.of(1)).toBe(LAG_RULES.startS);
    for (let i = 0; i < 9; i++) trim.learn(1, 0.6, 0);
    expect(trim.of(1)).toBe(LAG_RULES.startS);
  });
});

describe('Takt', () => {
  it('bewertet symmetrisch um das Ziel', () => {
    expect(gradeOf(-HIT_WINDOWS.perfect)).toBe('perfect');
    expect(gradeOf(HIT_WINDOWS.good)).toBe('good');
    expect(gradeOf(-0.23)).toBeNull();
  });

  it('meldet Schläge und wechselt das Tempo ab dem nächsten', () => {
    const beat = new BeatClock(0.5, 1);
    expect(beat.tick(0.9)).toBe(false);
    beat.interval = 0.25;
    expect(beat.tick(1)).toBe(true);
    expect([beat.count, beat.lastAt, beat.nextAt]).toEqual([0, 1, 1.25]);
    expect(beat.phase(1.125)).toBeCloseTo(0.5);
  });

  it('Bots drücken im Mittel mit der üblichen Leitung', () => {
    const rng = createMinigameRng(4);
    const times = Array.from({ length: 400 }, () => pressTime(0, BOT_PROFILES.normal, rng));
    expect(times.reduce((a, b) => a + b) / 400).toBeCloseTo(LAG_RULES.startS, 1);
  });
});
