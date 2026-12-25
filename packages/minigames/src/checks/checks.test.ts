/**
 * Gemeinsame Prüfungen der Rotation (CHAOS-84, README §5.2/§5.5):
 *
 * - **Vielfalt:** Jedes Spiel unterscheidet sich von jedem anderen in ≥ 3 von 7 Merkmalen
 *   (Steckbriefe aus `../steckbriefe.ts`, Baukasten ADR-021).
 * - **Bot-Fairness:** feste Tische und Schwellen aus `fairness.ts`, CI-Stichprobe je Spiel.
 *
 * Ein neues Spiel in `ROTATION` ohne Steckbrief oder Fairness-Harness lässt diesen Test
 * scheitern (Definition of Done, README §5.3).
 *
 * Prüfbericht mit vielen Seeds (schreibt `docs/minigames/pruefbericht.md`, dauert Minuten):
 *
 * ```sh
 * PRUEFBERICHT=1 pnpm exec vitest run packages/minigames/src/checks --silent=false
 * ```
 *
 * `FAIRNESS_SEEDS` (Standard 200) setzt die Seeds je Tisch, `PRUEFBERICHT_NUR=<id>` misst ein
 * Spiel und gibt die Zeile nur aus.
 */
import { writeFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { getMinigameInfo, ROTATION } from '../catalog.ts';
import {
  checkFairness,
  fairnessTable,
  FAIRNESS_THRESHOLDS,
  intruderTable,
  LeadCounter,
  measureFairness,
  relativeGap,
  wilsonInterval,
  winShare,
  type FairnessReport,
} from './fairness.ts';
import { FAIRNESS_HARNESSES } from './harnesses.ts';
import { havokHarness } from './havokHarness.ts';
import { kitHarness } from './kitHarness.ts';
import { sumoDecision } from '../eiswuerfel-sumo/bot.ts';
import { EiswuerfelSumo } from '../eiswuerfel-sumo/index.ts';
import { EISWUERFEL_SUMO_INFO } from '../eiswuerfel-sumo/info.ts';
import { HALLO_BOT_ADAPTER } from '../hallo-baukasten/bot.ts';
import { HALLO_BAUKASTEN_INFO } from '../hallo-baukasten/info.ts';
import { checkCoop, coopTable, measureCoop, type CoopReport } from './coopFairness.ts';
import { COOP_HARNESSES } from './coopHarnesses.ts';
import { checkPair, measurePair, pairTable, type PairReport } from './pairFairness.ts';
import { PAIR_HARNESSES } from './pairHarnesses.ts';
import { checkSolo, measureSolo, soloTable, type SoloReport } from './soloFairness.ts';
import { SOLO_HARNESSES } from './soloHarnesses.ts';
import { dauerDruecker, type Steckbrief } from '@chaos-party/minigame-kit';
import { getSteckbrief } from '../steckbriefe.ts';
import { checkVariety, nearestGame, varietyTable, VARIETY_EXCEPTIONS } from './variety.ts';

/** Rotation ohne die Spiele „Einer gegen alle“. */
const FREE_FOR_ALL = ROTATION.filter((id) => !SOLO_HARNESSES[id] && !PAIR_HARNESSES[id]);

/** Steckbriefe der Rotation aus `steckbriefe.ts` (Baukasten, ADR-021). */
function rotationProfiles(): Map<string, Steckbrief> {
  const profiles = new Map<string, Steckbrief>();
  for (const id of ROTATION) {
    const steckbrief = getSteckbrief(id);
    if (steckbrief) profiles.set(id, steckbrief);
  }
  return profiles;
}

describe('Vielfalt der Rotation (README §5.5)', () => {
  it('jedes Spiel der Rotation hat einen Steckbrief', () => {
    expect(ROTATION.filter((id) => !getSteckbrief(id))).toEqual([]);
  });

  it('jedes Spiel unterscheidet sich von jedem anderen in mindestens 3 Merkmalen', () => {
    const violations = checkVariety(rotationProfiles());
    const text = violations.map(
      ({ id, nearest }) =>
        `${id} ≈ ${nearest.id}: nur ${nearest.distance} Unterschiede, gleich: ${nearest.shared.join(', ')}`,
    );
    expect(text).toEqual([]);
  });

  it('Ausnahmen nennen Spiele der Rotation und haben eine Begründung', () => {
    for (const exception of VARIETY_EXCEPTIONS) {
      expect(ROTATION).toContain(exception.id);
      expect(ROTATION).toContain(exception.with);
      expect(exception.reason.length).toBeGreaterThan(20);
    }
  });

  it('nennt das ähnlichste Spiel und erkennt jedes zu ähnliche Paar', () => {
    const base: Steckbrief = {
      kernverb: 'fangen',
      ziel: 'meiste',
      arena: 'rund',
      kamera: 'schraeg',
      bedienung: 'SA',
      spielform: 'FFA',
      tempo: 'hektisch',
    };
    const profiles = new Map<string, Steckbrief>([
      ['alt', base],
      ['nah', { ...base, ziel: 'ueberleben', tempo: 'ruhig', ort: 'teich' }],
      ['fern', { ...base, kernverb: 'zielen', ziel: 'genau', arena: 'buehne', kamera: 'fest' }],
    ]);
    // Der Ort zählt nicht zum Abstand.
    expect(nearestGame('nah', profiles)).toEqual({
      id: 'alt',
      distance: 2,
      shared: ['kernverb', 'arena', 'kamera', 'bedienung', 'spielform'],
    });
    expect(checkVariety(profiles).map((v) => [v.id, v.nearest.id])).toEqual([
      ['alt', 'nah'],
      ['nah', 'alt'],
    ]);
    expect(checkVariety(profiles, [{ id: 'nah', with: 'alt', reason: 'x' }])).toEqual([]);
    // Ein drittes, ebenso nahes Spiel bleibt trotz Ausnahme für das erste Paar sichtbar.
    profiles.set('zwilling', { ...base, kernverb: 'ausweichen', tempo: 'ruhig' });
    expect(
      checkVariety(profiles, [{ id: 'nah', with: 'alt', reason: 'x' }]).some(
        (v) => v.id === 'zwilling',
      ),
    ).toBe(true);
    expect(varietyTable(profiles)).toContain('| nah |');
  });
});

describe('Bot-Fairness: Bausteine', () => {
  it('Siegquote, Abstand und Führungswechsel rechnen Gleichstand richtig', () => {
    expect(winShare({ scores: [5, 5, 1], leadChanges: 0 }, 0, 'higher')).toBe(0.5);
    expect(winShare({ scores: [5, 5, 1], leadChanges: 0 }, 2, 'lower')).toBe(1);
    expect(relativeGap([10, 6, 1], 'higher')).toBeCloseTo(0.4);
    expect(relativeGap([3, 3], 'higher')).toBe(0);
    expect(relativeGap([0, 0], 'higher')).toBe(0);
    const lead = new LeadCounter();
    for (const scores of [
      [0, 0],
      [1, 0],
      [1, 1],
      [1, 2],
      [3, 2],
    ]) {
      lead.update(scores);
    }
    expect(lead.changes).toBe(2);
  });

  it('Baukasten-Anbindung (kitHarness) misst ein Spiel mit Adapter und Dauerdrücker', async () => {
    const harness = kitHarness({
      info: HALLO_BAUKASTEN_INFO,
      adapter: HALLO_BOT_ADAPTER,
      intruders: [dauerDruecker()],
      ciSeeds: 4,
    });
    expect(harness.intruders.map((intruder) => intruder.id)).toEqual(['dauer']);
    const match = await harness.play(
      [{ skill: 'profi' }, { skill: 'normal', strategy: 'dauer' }],
      5,
    );
    expect(match.scores).toHaveLength(2);
    expect(await harness.play([{ skill: 'profi' }, { skill: 'neuling' }], 5)).toEqual(
      await harness.play([{ skill: 'profi' }, { skill: 'neuling' }], 5),
    );
    const report = await measureFairness(harness);
    expect(report.intruders).toHaveLength(1);
  });

  it('Havok-Anbindung (havokHarness) spielt das echte Modul mit Strategie je Platz', async () => {
    const strategies: string[] = [];
    const harness = havokHarness({
      info: EISWUERFEL_SUMO_INFO,
      create: () => new EiswuerfelSumo(),
      view: (game) => game.view(),
      pawns: (view) => view.pawns,
      decide: (me, view, skill, rng, strategy) => {
        strategies.push(`${me.slot}:${strategy}`);
        return sumoDecision(me, view, skill, rng, strategy === 'mitte' ? 'mitte' : 'normal');
      },
      intruders: [{ id: 'dauer', label: 'Dauerrempler' }],
    });
    expect(harness.ciSeeds).toBe(8);
    expect(harness.scoring).toBe('higher');
    const seats = [{ skill: 'profi' as const }, { skill: 'neuling' as const, strategy: 'mitte' }];
    const match = await harness.play(seats, 2);
    expect(match.scores).toHaveLength(2);
    // Gleich zu Beginn plant jeder Platz (wie `pawnBotDriver`), danach im Takt seines Könnens.
    expect(strategies.slice(0, 2)).toEqual(['1:normal', '2:mitte']);
    expect(await harness.play(seats, 2)).toEqual(match);
  });

  it('Wilson-Bereich wird mit mehr Seeds enger', () => {
    const small = wilsonInterval(0.1, 12);
    const large = wilsonInterval(0.1, 200);
    expect(small.low).toBeLessThan(large.low);
    expect(small.high).toBeGreaterThan(large.high);
    expect(large.low).toBeGreaterThan(0.05);
    expect(wilsonInterval(0, 0)).toEqual({ low: 0, high: 1 });
  });

  it('meldet eindeutige Verstöße und achtet begründete Ausnahmen', () => {
    const report: FairnessReport = {
      id: 'test',
      seeds: 200,
      tieForFirst: 0.4,
      gap12: 0.6,
      leadChanges: 0.2,
      noviceWins: 0,
      proWins: 0.9,
      intruders: [{ id: 'dauer', label: 'Dauerdrücken', factor: 2.4 }],
      ms: 0,
    };
    expect(checkFairness(report).map((v) => v.metric)).toEqual([
      'maxTieForFirst',
      'maxGap12',
      'minLeadChanges',
      'minNoviceWins',
      'maxIntruderFactor',
    ]);
    expect(
      checkFairness(report, [{ metric: 'maxGap12', value: 0.6, reason: 'Test' }]).map(
        (v) => v.metric,
      ),
    ).not.toContain('maxGap12');
    // Gleiche Quote, kleine Stichprobe: noch kein eindeutiger Verstoß.
    expect(checkFairness({ ...report, seeds: 3 }).map((v) => v.metric)).not.toContain(
      'maxTieForFirst',
    );
    expect(fairnessTable([report])).toContain('2,40 (Dauerdrücken)');
    expect(intruderTable([report])).toContain('| test | Dauerdrücken | 2,40 |');
  });

  it('Schwellen sind in sich stimmig', () => {
    const t = FAIRNESS_THRESHOLDS;
    expect(t.minNoviceWins).toBeLessThan(t.maxNoviceWins);
    expect(t.maxNoviceWins).toBeLessThanOrEqual(t.minProWins);
    expect(t.maxIntruderFactor).toBeGreaterThan(1);
  });
});

describe('Bot-Fairness der Rotation (README §5.2)', () => {
  it('jedes Spiel der Rotation hat einen Fairness-Harness und umgekehrt', () => {
    // Spiele „Einer gegen alle“ und „Zwei gegen zwei“ messen nach Seiten
    // (`solo.test.ts`, CHAOS-110; `pair.test.ts`, CHAOS-111). Koop misst beides (`coop.test.ts`).
    expect(Object.keys(FAIRNESS_HARNESSES).sort()).toEqual([...FREE_FOR_ALL].sort());
    for (const [id, harness] of Object.entries(FAIRNESS_HARNESSES)) {
      expect(harness.id).toBe(id);
      expect(harness.scoring).toBe(getMinigameInfo(id)?.scoring);
      expect(harness.intruders.length).toBeGreaterThan(0);
      for (const exception of harness.exceptions ?? []) {
        expect(exception.reason.length).toBeGreaterThan(40);
      }
    }
  });

  it.each([...FREE_FOR_ALL])(
    '%s hält die Schwellen in der CI-Stichprobe ein',
    { timeout: 120_000 },
    async (id) => {
      const harness = FAIRNESS_HARNESSES[id];
      if (!harness) throw new Error(`Fairness-Harness fehlt für ${id}`);
      const report = await measureFairness(harness);
      const violations = checkFairness(report, harness.exceptions);
      expect(violations.map((v) => `${v.text}: ${v.value.toFixed(2)} (Grenze ${v.limit})`)).toEqual(
        [],
      );
      // Gleiche Seeds, gleiche Zahlen.
      const seats = [{ skill: 'normal' as const }, { skill: 'neuling' as const }];
      expect(await harness.play(seats, 3)).toEqual(await harness.play(seats, 3));
    },
  );
});

describe.runIf(process.env.PRUEFBERICHT === '1')('Prüfbericht (PRUEFBERICHT=1)', () => {
  it(
    'misst alle Spiele mit vielen Seeds und schreibt den Bericht',
    { timeout: 3_600_000 },
    async () => {
      const seeds = Number(process.env.FAIRNESS_SEEDS ?? 200);
      const only = process.env.PRUEFBERICHT_NUR;
      const reports: FairnessReport[] = [];
      const solos: SoloReport[] = [];
      const pairs: PairReport[] = [];
      const coops: CoopReport[] = [];
      for (const id of ROTATION) {
        if (only && id !== only) continue;
        const harness = FAIRNESS_HARNESSES[id];
        const solo = SOLO_HARNESSES[id];
        const pair = PAIR_HARNESSES[id];
        const coop = COOP_HARNESSES[id];
        if (harness) reports.push(await measureFairness(harness, seeds));
        if (solo) solos.push(measureSolo(solo, seeds));
        if (pair) pairs.push(measurePair(pair, seeds));
        if (coop) coops.push(measureCoop(coop, seeds));
      }
      const verdicts = reports.map((report) => {
        const harness = FAIRNESS_HARNESSES[report.id];
        const open = checkFairness(report, harness?.exceptions);
        const excused = (harness?.exceptions ?? []).map((e) => `Ausnahme ${e.metric}: ${e.reason}`);
        const status = open.length === 0 ? 'besteht' : open.map((v) => v.text).join('; ');
        return `- **${report.id}:** ${status}${excused.length ? `\n  - ${excused.join('\n  - ')}` : ''}`;
      });
      const soloVerdicts = solos.map((report) => {
        const open = checkSolo(report, SOLO_HARNESSES[report.id]?.exceptions);
        return `- **${report.id}:** ${open.length === 0 ? 'besteht' : open.join('; ')}`;
      });
      const pairVerdicts = pairs.map((report) => {
        const open = checkPair(report, PAIR_HARNESSES[report.id]?.exceptions);
        return `- **${report.id}:** ${open.length === 0 ? 'besteht' : open.join('; ')}`;
      });
      const coopVerdicts = coops.map((report) => {
        const open = checkCoop(report);
        return `- **${report.id} (gemeinsames Ziel):** ${open.length === 0 ? 'besteht' : open.join('; ')}`;
      });
      const markdown = [
        '# Prüfbericht Minispiele',
        '',
        `Erzeugt von \`packages/minigames/src/checks/checks.test.ts\` (CHAOS-84) mit ${seeds} Seeds je Tisch. Regeln, Tische und Begründung der Schwellen: [\`pruefungen.md\`](pruefungen.md). Neu erzeugen:`,
        '',
        '```sh',
        'PRUEFBERICHT=1 pnpm exec vitest run packages/minigames/src/checks --silent=false',
        '```',
        '',
        '## Bot-Fairness',
        '',
        fairnessTable(reports),
        '',
        '## Einer gegen alle',
        '',
        soloTable(solos),
        '',
        '## Zwei gegen zwei',
        '',
        pairTable(pairs),
        '',
        '## Gemeinsam gegen das Chaos',
        '',
        coopTable(coops),
        '',
        '## Ergebnis je Spiel',
        '',
        ...verdicts,
        ...soloVerdicts,
        ...pairVerdicts,
        ...coopVerdicts,
        '',
        '## Eindringling-Test je Strategie',
        '',
        '3 Spieler, Strategie gegen zwei normale Bots, Platz reihum. Siegfaktor = Siegquote × 3 (1,00 = fair).',
        '',
        intruderTable(reports),
        '',
        '## Vielfalts-Steckbriefe',
        '',
        varietyTable(rotationProfiles()),
        '',
      ].join('\n');
      if (only) console.log(markdown);
      else
        await writeFile(
          new URL('../../../../docs/minigames/pruefbericht.md', import.meta.url),
          markdown,
        );
      expect(reports.length + solos.length + pairs.length).toBeGreaterThan(0);
    },
  );
});
