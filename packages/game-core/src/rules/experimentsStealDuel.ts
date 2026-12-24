/**
 * Münzklau als Drück-Duell (CHAOS-262, `docs/experiments.md` EXP-058). Zwei Fragen: Wie viel
 * wechselt den Besitzer, wenn beide gleich schnell oder verschieden schnell drücken? Und was
 * macht das Duell mit der ganzen Partie (Dauer, Beute, Sieg der schnellen Finger)?
 *
 * ```sh
 * EXPERIMENTS=stealduel pnpm exec vitest run packages/game-core/src/rules/experimentsStealDuel.test.ts --silent=false
 * ```
 *
 * Die Bots drücken gleichmäßig mit fester Rate ± Streuung. Wie schnell Menschen am Glas
 * wirklich tippen und ob es Spaß macht, zeigt nur der Playtest.
 */
import { mashTimes } from '../ai/duel.ts';
import { WACKELWALD } from '../board/wackelwald.ts';
import { createRng } from '../rng.ts';
import { withStealDuel } from './defaults.ts';
import { duelLoss } from './duel.ts';
import {
  EXPERIMENT_POLICY,
  mean,
  num,
  pct,
  seedRange,
  seedText,
  toMarkdown,
  type Table,
} from './experiments.ts';
import { M4_RULES, ROTATION_SPECS } from './experimentsM4.ts';
import { simulateGame, type SimulationResult } from './simulate.ts';

export const LEAD_FACTORS: readonly number[] = [1, 1.5, 2, 3];
/** Drücker je Sekunde: Dieb gegen Opfer. */
export const MATCHUPS: readonly (readonly [attacker: number, target: number])[] = [
  [6, 6],
  [6.5, 6],
  [7.5, 6],
  [9, 6],
  [6, 7.5],
  [6, 9],
  [6, 0],
];
const PLAY_MS = 4000;
const STAKE = 5;

/** Mittlere Beute (Anteil am Einsatz) sowie Anteil „alles“ und „nichts“ je Paarung. */
export function matchupExperiment(samples = 2000): Table {
  const rows = MATCHUPS.map(([attacker, target]) => {
    const rng = createRng(262);
    const presses = Array.from({ length: samples }, () => ({
      attacker: mashTimes(rng, attacker, PLAY_MS).length,
      target: mashTimes(rng, target, PLAY_MS).length,
    }));
    return [
      `${num(attacker)} : ${num(target)}`,
      ...LEAD_FACTORS.map((factor) => {
        const losses = presses.map((p) => duelLoss(STAKE, p, factor));
        const all = mean(losses.map((loss) => (loss === STAKE ? 1 : 0)));
        const none = mean(losses.map((loss) => (loss === 0 ? 1 : 0)));
        return `${num(mean(losses))} (${pct(all)} / ${pct(none)})`;
      }),
    ];
  });
  return {
    title: `EXP-058a: Beute bei Einsatz ${String(STAKE)}, 4 s Drücken (alles / nichts)`,
    headers: ['Tempo Dieb : Opfer', ...LEAD_FACTORS.map((f) => `Faktor ${num(f)}`)],
    rows,
  };
}

export interface StealDuelSetup {
  readonly seeds: readonly number[];
  readonly players: readonly (2 | 3 | 4)[];
  readonly rounds: number;
}

export const STEAL_DUEL_SETUP: StealDuelSetup = {
  seeds: seedRange(200),
  players: [2, 4],
  rounds: 10,
};

/** Platz 1 drückt schneller als alle anderen (6 je Sekunde). */
const FAST_RATE = 9;

export function simulateStealDuel(
  leadFactor: number | null,
  fast: boolean,
  seed: number,
  players: 2 | 3 | 4,
  rounds: number,
): SimulationResult {
  return simulateGame({
    board: WACKELWALD,
    rules:
      leadFactor === null
        ? M4_RULES
        : withStealDuel({ introMs: 2000, playMs: PLAY_MS, leadFactor }, M4_RULES),
    rounds,
    seed,
    players,
    minigames: ROTATION_SPECS,
    policy: { ...EXPERIMENT_POLICY, ...(fast ? { mashRates: { 1: FAST_RATE } } : {}) },
  });
}

export function gameExperiment(setup: StealDuelSetup = STEAL_DUEL_SETUP): Table {
  const rows: string[][] = [];
  for (const factor of [null, ...LEAD_FACTORS]) {
    for (const players of setup.players) {
      const run = (fast: boolean) =>
        setup.seeds.map((seed) => simulateStealDuel(factor, fast, seed, players, setup.rounds));
      const equal = run(false);
      const fast = factor === null ? equal : run(true);
      const steals = equal.reduce((sum, r) => sum + r.coinSteals, 0);
      const wins = (results: readonly SimulationResult[]) =>
        mean(results.map((r) => (r.ranking.some((e) => e.place === 1 && e.slot === 1) ? 1 : 0)));
      rows.push([
        factor === null ? 'ohne Duell' : `Duell, Faktor ${num(factor)}`,
        String(players),
        num(mean(equal.map((r) => r.duels.length)), 2),
        steals === 0 ? '–' : num(equal.reduce((sum, r) => sum + r.coinsStolen, 0) / steals, 2),
        num(mean(equal.map((r) => r.durationMs)) / 60_000, 2),
        pct(wins(equal)),
        factor === null ? '–' : pct(wins(fast)),
      ]);
    }
  }
  return {
    title: `EXP-058b: Ganze Partien (${String(setup.rounds)} Runden, ${seedText(setup)})`,
    headers: [
      'Variante',
      'Sp.',
      'Duelle je Partie',
      'Beute je Klau',
      'Dauer (min)',
      'Sieg Platz 1 (alle 6/s)',
      'Sieg Platz 1 (mit 9/s)',
    ],
    rows,
  };
}

export function runStealDuelExperiment(): string {
  return [toMarkdown(matchupExperiment()), toMarkdown(gameExperiment())].join('\n\n');
}
