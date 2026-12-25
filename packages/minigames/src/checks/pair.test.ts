/**
 * Fairness, Zusammenspiel und Eingabelatenz der Spiele „Zwei gegen zwei“ (CHAOS-111, README §5.2),
 * auch zu dritt und zu zweit. Regeln und Schwellen: `pairFairness.ts`,
 * `docs/minigames/pruefungen.md`.
 *
 * Messung mit vielen Seeds (gibt die Tabelle aus):
 * `PAAR_SEEDS=200 PAAR_NUR=<id> pnpm exec vitest run packages/minigames/src/checks/pair.test.ts --silent=false`
 */
import { describe, expect, it } from 'vitest';
import { MINIGAME_INFOS, ROTATION } from '../catalog.ts';
import { checkPair, measurePair, pairTable } from './pairFairness.ts';
import { PAIR_HARNESSES } from './pairHarnesses.ts';

/** So viel ihres Punkteanteils behält eine Seite, auf der jemand 100 ms langsamer ist. */
const MIN_SLOW = 0.6;

const inRotation = MINIGAME_INFOS.filter(
  (info) => info.teamPlay?.form === '2v2' && ROTATION.includes(info.id),
).map((info) => info.id);

describe('Zwei gegen zwei (CHAOS-111)', () => {
  it('jedes Spiel der Rotation mit Spielform 2 gegen 2 wird hier gemessen', () => {
    expect(Object.keys(PAIR_HARNESSES).sort()).toEqual([...inRotation].sort());
  });

  it.each(Object.values(PAIR_HARNESSES).map((harness) => [harness.id, harness] as const))(
    '%s: beide Seiten haben eine Chance, auch allein und mit langsamer Leitung',
    { timeout: 120_000 },
    (_id, harness) => {
      const report = measurePair(harness);
      expect(checkPair(report, harness.exceptions)).toEqual([]);
      expect(report.slow).toBeGreaterThan(MIN_SLOW);
      const seats = [[{ skill: 'normal' as const }], [{ skill: 'neuling' as const }]] as const;
      expect(harness.play(seats, 3)).toEqual(harness.play(seats, 3));
    },
  );
});

describe.runIf(process.env.PAAR_SEEDS)('Messung (PAAR_SEEDS)', () => {
  it('druckt die Tabelle', { timeout: 3_600_000 }, () => {
    const only = process.env.PAAR_NUR?.split(/[ ,]+/).filter(Boolean) ?? [];
    const reports = Object.values(PAIR_HARNESSES)
      .filter(({ id }) => only.length === 0 || only.includes(id))
      .map((harness) => measurePair(harness, Number(process.env.PAAR_SEEDS)));
    console.log(pairTable(reports));
    for (const report of reports) {
      const open = checkPair(report, PAIR_HARNESSES[report.id]?.exceptions);
      console.log(`• ${report.id}: ${open.length === 0 ? 'besteht' : open.join('; ')}`);
      const list = report.intruders.map((e) => `${e.label} ${e.factor.toFixed(2)}`);
      console.log(`• ${list.join(', ')} (${(report.ms / 1000).toFixed(1)} s)`);
    }
    expect(reports.length).toBeGreaterThan(0);
  });
});
