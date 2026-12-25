/**
 * Fairness, Können und Eingabelatenz der Spiele „Einer gegen alle“ (CHAOS-110, README §5.2). Die
 * Einzelne soll gegen drei in 35–55 % der Partien gewinnen; auch die Ersatzformen zu dritt und zu
 * zweit werden gemessen. Regeln und Schwellen: `soloFairness.ts`, `docs/minigames/pruefungen.md`.
 *
 * Messung mit vielen Seeds (gibt die Tabelle aus):
 * `SOLO_SEEDS=200 SOLO_NUR=<id> pnpm exec vitest run packages/minigames/src/checks/solo.test.ts --silent=false`
 */
import { BOT_LEVEL_STRENGTH } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { MINIGAME_INFOS, ROTATION } from '../catalog.ts';
import { soloWinRate } from './botStrength.ts';
import { checkSolo, measureSolo, soloTable } from './soloFairness.ts';
import { SOLO_HARNESSES } from './soloHarnesses.ts';

/** So viel ihres Punkteanteils behält eine Seite, auf der jemand 100 ms langsamer ist. */
const MIN_SLOW = 0.6;

const inRotation = MINIGAME_INFOS.filter(
  (info) => info.teamPlay?.form === '1v3' && ROTATION.includes(info.id),
).map((info) => info.id);

describe('Einer gegen alle (CHAOS-110)', () => {
  it('jedes Spiel der Rotation mit Spielform 1 gegen 3 wird hier gemessen', () => {
    expect(Object.keys(SOLO_HARNESSES).sort()).toEqual([...inRotation].sort());
  });

  it.each(Object.values(SOLO_HARNESSES).map((harness) => [harness.id, harness] as const))(
    '%s: beide Seiten haben eine Chance, auch mit langsamer Leitung',
    { timeout: 120_000 },
    (_id, harness) => {
      const report = measureSolo(harness);
      expect(checkSolo(report, harness.exceptions)).toEqual([]);
      expect(report.slowSolo).toBeGreaterThan(MIN_SLOW);
      expect(report.slowRest).toBeGreaterThan(MIN_SLOW);
      const seats = [{ skill: 'normal' as const }, { skill: 'neuling' as const }];
      expect(harness.play(seats, 1, 3)).toEqual(harness.play(seats, 1, 3));
    },
  );
});

/** Nur leichte KI-Spieler am Tisch: Trotzdem gewinnt nicht fast immer dieselbe Seite (CHAOS-265). */
describe('Einer gegen alle mit leichten KI-Spielern (CHAOS-265)', () => {
  it.each(['kegelriese', 'schneefestung'])(
    '%s: allein 30 bis 65 % der Siege',
    { timeout: 60_000 },
    async (id) => {
      const rate = await soloWinRate(id, BOT_LEVEL_STRENGTH.leicht, 100);
      expect(rate).toBeGreaterThanOrEqual(0.3);
      expect(rate).toBeLessThanOrEqual(0.65);
    },
  );
});

describe.runIf(process.env.SOLO_SEEDS)('Messung (SOLO_SEEDS)', () => {
  it('druckt die Tabelle', { timeout: 3_600_000 }, async () => {
    const only = process.env.SOLO_NUR?.split(/[ ,]+/).filter(Boolean) ?? [];
    const reports = Object.values(SOLO_HARNESSES)
      .filter(({ id }) => only.length === 0 || only.includes(id))
      .map((harness) => measureSolo(harness, Number(process.env.SOLO_SEEDS)));
    console.log(soloTable(reports));
    for (const report of reports) {
      const open = checkSolo(report, SOLO_HARNESSES[report.id]?.exceptions);
      console.log(`• ${report.id}: ${open.length === 0 ? 'besteht' : open.join('; ')}`);
      const list = report.intruders.map((e) => `${e.label}/${e.role} ${e.factor.toFixed(2)}`);
      console.log(`• ${list.join(', ')} (${(report.ms / 1000).toFixed(1)} s)`);
    }
    for (const { id, seeds } of reports) {
      const rates: string[] = [];
      for (const [level, strength] of Object.entries(BOT_LEVEL_STRENGTH)) {
        rates.push(`${level} ${((await soloWinRate(id, strength, seeds)) * 100).toFixed(0)} %`);
      }
      console.log(`• ${id}: allein gewinnt, wenn alle gleich stark sind: ${rates.join(', ')}`);
    }
    expect(reports.length).toBeGreaterThan(0);
  });
});
