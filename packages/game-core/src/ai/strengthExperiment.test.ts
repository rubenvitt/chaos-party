/**
 * EXP-045 (CHAOS-183): Zielwerte der KI-Stärken gegen die Mensch-Näherung. Schnelle Prüfung mit
 * wenigen Seeds immer; volle Tabellen mit `EXPERIMENTS=strength` (einzeln per `-t`, z. B.
 * `-t Aufholhilfe`).
 */
import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES, withRules, withTailwind } from '../rules/defaults.ts';
import type { RuleSet } from '../types.ts';
import {
  minigameTheta,
  playStrengthMatch,
  runStrengthLineup,
  type HumanLevel,
  type StrengthMatchOptions,
  type StrengthSeat,
  type StrengthSummary,
} from './strengthExperiment.ts';
import { BOARD_AI_PERSONALITIES } from './personality.ts';
import type { BoardAiStrength } from './strength.ts';

/** Laufzeit-Globals ohne Node-/DOM-Typen (game-core kennt `process` und `console` nicht). */
const runtime = globalThis as {
  process?: { env?: Record<string, string | undefined> };
  console?: { log: (...values: unknown[]) => void };
};

const HUMANS: readonly HumanLevel[] = ['schwach', 'typisch', 'stark'];
const FIXED: readonly BoardAiStrength[] = ['leicht', 'mittel', 'schwer'];
const STRENGTHS: readonly BoardAiStrength[] = [...FIXED, 'dynamisch'];

const human = (level: HumanLevel): StrengthSeat => ({ kind: 'human', level });
const ai = (strength: BoardAiStrength): StrengthSeat => ({ kind: 'ai', strength });
const three = (seat: StrengthSeat): StrengthSeat[] => [seat, seat, seat];

const aiAgainstHumans = (
  strength: BoardAiStrength,
  level: HumanLevel,
  seeds: number,
  options?: StrengthMatchOptions,
) => runStrengthLineup(ai(strength), three(human(level)), seeds, options);
const humanAgainstAis = (
  level: HumanLevel,
  strength: BoardAiStrength,
  seeds: number,
  options?: StrengthMatchOptions,
) => runStrengthLineup(human(level), three(ai(strength)), seeds, options);

/** Größter Abstand zur fairen Siegquote (25 %) über alle Mensch-Näherungen. */
function worstCase(rates: readonly number[]): number {
  return Math.max(...rates.map((rate) => Math.abs(rate - 0.25)));
}

describe('EXP-045: KI-Stärken gegen die Mensch-Näherung', () => {
  // Standardfehler bei 600 Partien ≤ 2 Prozentpunkte; feste Seeds, also kein Flackern.
  const SEEDS = 600;

  it('ist je Seed deterministisch', () => {
    const seats = [human('typisch'), ai('leicht'), ai('dynamisch'), ai('schwer')];
    expect(playStrengthMatch(5, seats)).toEqual(playStrengthMatch(5, seats));
  });

  it('Können-Modell: Neuling unter Normal unter Profi, Normal = 0', () => {
    expect(minigameTheta('sockenregen', 0.5)).toBeCloseTo(0);
    expect(minigameTheta('sockenregen', 0)).toBeLessThan(0);
    expect(minigameTheta('sockenregen', 1)).toBeGreaterThan(0);
    expect(minigameTheta('noch-nicht-gemessen', 1)).toBeGreaterThan(0);
  });

  it('eine KI gegen drei typische Menschen: leicht 5–15 %, mittel 20–35 %, schwer 35–50 %', () => {
    // Mehr Partien als sonst: „mittel“ liegt bei 22 %, also nur gut einen Standardfehler (600
    // Partien) über der Grenze. Jede Welle würfelt die Spielfolge neu (CHAOS-100).
    const rate = (strength: BoardAiStrength, factor = 4) =>
      aiAgainstHumans(strength, 'typisch', SEEDS * factor).winRate;
    // „leicht“ liegt bei 5,6 % (16.000 Partien, CHAOS-108), 2.400 Partien streuen bis unter 5 %.
    const [leicht, mittel, schwer] = [rate('leicht', 16), rate('mittel'), rate('schwer')];
    expect(leicht).toBeGreaterThanOrEqual(0.05);
    expect(leicht).toBeLessThanOrEqual(0.15);
    expect(mittel).toBeGreaterThanOrEqual(0.2);
    expect(mittel).toBeLessThanOrEqual(0.35);
    expect(schwer).toBeGreaterThanOrEqual(0.35);
    expect(schwer).toBeLessThanOrEqual(0.5);
  }, 180_000);

  it('allein gegen drei KI: schwache Menschen haben gegen leicht eine faire Chance', () => {
    expect(humanAgainstAis('schwach', 'leicht', SEEDS).winRate).toBeGreaterThanOrEqual(0.2);
    // Schwer ist hart, aber nicht aussichtslos.
    expect(humanAgainstAis('typisch', 'schwer', SEEDS).winRate).toBeGreaterThanOrEqual(0.07);
  }, 60_000);

  it('„dynamisch“ bleibt näher an fair als jede feste Stufe (CHAOS-187)', () => {
    const worst = (strength: BoardAiStrength) =>
      worstCase(HUMANS.map((level) => aiAgainstHumans(strength, level, SEEDS).winRate));
    const dynamic = worst('dynamisch');
    for (const strength of FIXED) expect(dynamic, strength).toBeLessThan(worst(strength));
  }, 60_000);
});

describe.runIf(runtime.process?.env?.EXPERIMENTS === 'strength')('EXP-045: Tabellen', () => {
  const SEEDS = 2000;
  const pct = (value: number) => `${(value * 100).toFixed(1)} %`;
  const print = (title: string, head: string, rows: readonly string[]) => {
    const columns = head.split('|').length;
    runtime.console?.log(
      [`\n### ${title}\n`, `| ${head} |`, `|${' --- |'.repeat(columns)}`, ...rows].join('\n'),
    );
  };
  const line = (label: string, r: StrengthSummary) =>
    `| ${label} | ${pct(r.winRate)} | ${r.trophyGap.toFixed(2)} | ${r.coinGap.toFixed(1)} | ${r.minigamePlace.toFixed(2)} | ${r.minutes.toFixed(1)} | ${r.endStrength?.toFixed(2) ?? '–'} |`;
  const HEAD =
    'Aufstellung | Siegquote | Trophäen-Abstand | Münz-Abstand | Ø Platz im Minispiel | Dauer (min) | s am Ende';

  it('eine KI gegen drei Menschen', () => {
    const rows = STRENGTHS.flatMap((strength) =>
      HUMANS.map((level) =>
        line(`${strength} gegen 3 × ${level}`, aiAgainstHumans(strength, level, SEEDS)),
      ),
    );
    print('1 KI gegen 3 Menschen', HEAD, rows);
  }, 300_000);

  it('Mensch allein gegen drei KI', () => {
    const rows = STRENGTHS.flatMap((strength) =>
      HUMANS.map((level) =>
        line(`${level} gegen 3 × ${strength}`, humanAgainstAis(level, strength, SEEDS)),
      ),
    );
    print('1 Mensch gegen 3 KI', HEAD, rows);
  }, 300_000);

  it('KI gegeneinander', () => {
    const rows = FIXED.flatMap((own) =>
      FIXED.filter((other) => other !== own).map((other) =>
        line(`${own} gegen 3 × ${other}`, runStrengthLineup(ai(own), three(ai(other)), SEEDS)),
      ),
    );
    print('1 KI gegen 3 KI', HEAD, rows);
  }, 300_000);

  it('Aufholhilfe: Trophäenwanderung und Rückenwind', () => {
    const variants: readonly (readonly [string, RuleSet])[] = [
      ['Standard (Trophäe vor die Letzten)', DEFAULT_RULES],
      [
        'Trophäe zufällig',
        withRules({ trophy: { ...DEFAULT_RULES.trophy, placement: 'random' } }, DEFAULT_RULES),
      ],
      ['Standard + Rückenwind', withTailwind()],
    ];
    const rows = STRENGTHS.flatMap((strength) =>
      variants.map(([label, rules]) =>
        line(
          `typisch gegen 3 × ${strength}, ${label}`,
          humanAgainstAis('typisch', strength, SEEDS, { rules }),
        ),
      ),
    );
    print('Aufholhilfe', HEAD, rows);
  }, 300_000);

  it('Spielstile: Siegquote je Stil in gemischten Partien', () => {
    const wins = new Map(BOARD_AI_PERSONALITIES.map((style) => [style, { games: 0, win: 0 }]));
    for (let seed = 1; seed <= SEEDS * 2; seed++) {
      const index = seed % 4;
      const seats = three(ai('mittel'));
      seats.splice(index, 0, human('typisch'));
      for (const entry of playStrengthMatch(seed, seats).seats) {
        const tally = entry.personality === null ? undefined : wins.get(entry.personality);
        if (!tally) continue;
        tally.games += 1;
        tally.win += entry.win;
      }
    }
    const rows = [...wins].map(([style, { games, win }]) => `| ${style} | ${pct(win / games)} |`);
    print('Spielstile (1 typischer Mensch + 3 × mittel)', 'Stil | Siegquote', rows);
  }, 300_000);
});
