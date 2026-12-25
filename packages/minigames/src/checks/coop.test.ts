/**
 * Gemeinsames Ziel, Trittbrettfahrer und Eingabelatenz der Spiele „Gemeinsam gegen das Chaos“
 * (CHAOS-112, README §5.2). Die Einzelwertung prüft `checks.test.ts` mit. Regeln und Schwellen:
 * `coopFairness.ts`, `docs/minigames/pruefungen.md`.
 *
 * Messung mit vielen Seeds (gibt die Tabelle aus, dazu die Einzelwertung):
 * `KOOP_SEEDS=200 KOOP_NUR=<id> pnpm exec vitest run packages/minigames/src/checks/coop.test.ts --silent=false`
 */
import { describe, expect, it } from 'vitest';
import { MINIGAME_INFOS, ROTATION } from '../catalog.ts';
import { checkCoop, coopTable, measureCoop } from './coopFairness.ts';
import { COOP_HARNESSES } from './coopHarnesses.ts';
import { checkFairness, fairnessTable, intruderTable, measureFairness } from './fairness.ts';
import { FAIRNESS_HARNESSES } from './harnesses.ts';

const inRotation = MINIGAME_INFOS.filter(
  (info) => info.teamPlay?.form === 'koop' && ROTATION.includes(info.id),
).map((info) => info.id);

describe('Gemeinsam gegen das Chaos (CHAOS-112)', () => {
  it('jedes Koop-Spiel der Rotation wird hier und in der Einzelwertung gemessen', () => {
    expect(Object.keys(COOP_HARNESSES).sort()).toEqual([...inRotation].sort());
    for (const id of inRotation) expect(FAIRNESS_HARNESSES[id]?.id).toBe(id);
  });

  it.each(Object.values(COOP_HARNESSES).map((harness) => [harness.id, harness] as const))(
    '%s: das Ziel ist erreichbar, und Trittbrettfahren lohnt sich nicht',
    { timeout: 120_000 },
    (_id, harness) => {
      expect(checkCoop(measureCoop(harness))).toEqual([]);
      const seats = [{ skill: 'normal' as const }, { skill: 'neuling' as const }];
      expect(harness.play(seats, 3)).toEqual(harness.play(seats, 3));
    },
  );
});

describe.runIf(process.env.KOOP_SEEDS)('Messung (KOOP_SEEDS)', () => {
  it('druckt die Tabellen', { timeout: 3_600_000 }, async () => {
    const seeds = Number(process.env.KOOP_SEEDS);
    const only = process.env.KOOP_NUR?.split(/[ ,]+/).filter(Boolean) ?? [];
    const list = Object.values(COOP_HARNESSES).filter(
      ({ id }) => only.length === 0 || only.includes(id),
    );
    const reports = list.map((harness) => measureCoop(harness, seeds));
    console.log(coopTable(reports));
    for (const report of reports) {
      const open = checkCoop(report);
      const factors = report.intruders.map((e) => `${e.label} ${e.factor.toFixed(2)}`);
      const shared = report.shared.map((stand) => stand.toFixed(1)).join(' / ');
      console.log(`• ${report.id}: ${open.length === 0 ? 'besteht' : open.join('; ')}`);
      console.log(`• Stand ${shared}, ${factors.join(', ')}`);
    }
    const singles = [];
    for (const { id } of list) {
      const harness = FAIRNESS_HARNESSES[id];
      if (harness) singles.push(await measureFairness(harness, seeds));
    }
    console.log(`${fairnessTable(singles)}\n${intruderTable(singles)}`);
    for (const report of singles) console.log(checkFairness(report).map(({ text }) => text));
    expect(reports.length).toBeGreaterThan(0);
  });
});
