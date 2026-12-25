/**
 * Bot-Prüfung für „Gemeinsam gegen das Chaos“ (CHAOS-112, README §5.2). Die Einzelwertung misst
 * `fairness.ts` wie bei jedem anderen Spiel. Hier geht es um das gemeinsame Ziel: Ist die Stufe zu
 * zweit, zu dritt und zu viert erreichbar, aber nicht geschenkt? Bringt Können die Gruppe weiter?
 * Und lohnt es sich, nichts zu tun oder nur an sich zu denken? Das zählt in Münzen, denn eine
 * schlechte Stufe kostet auch den ersten Platz. Schwellen: `docs/minigames/pruefungen.md`.
 */
import type { BotMatchAdapter, CoopRules, KitIntruder } from '@chaos-party/minigame-kit';
import {
  createMinigameRng,
  KOOP_MAX_TIER,
  rankByScore,
  type MinigameInfo,
} from '@chaos-party/minigame-sdk';
import type { FairnessSkill } from './fairness.ts';
import { KIT_SKILL_PROFILES } from './kitHarness.ts';
import { delayed } from './soloFairness.ts';

const STEP_S = 1 / 60;
/** 100 ms auf einer Strecke (wie `latency.test.ts`). */
const SLOW_STEPS = 6;
/** Münzen je Platz bei voller Stufe (`DEFAULT_TEAM_REWARDS.koop` in game-core). */
const REWARDS = [12, 9, 6, 3] as const;

export interface CoopSeat {
  readonly skill: FairnessSkill;
  readonly strategy?: string;
  readonly delaySteps?: number;
  /** Legt das Handy weg und tut nichts. */
  readonly away?: boolean;
}

export interface CoopMatch {
  readonly tier: number;
  readonly shared: number;
  readonly scores: readonly number[];
  /** Münzen je Sitz: Platz mal Stufe. */
  readonly coins: readonly number[];
}

export interface CoopHarness {
  readonly id: string;
  readonly intruders: readonly { readonly id: string; readonly label: string }[];
  readonly ciSeeds: number;
  play(seats: readonly CoopSeat[], seed: number): CoopMatch;
}

export interface CoopHarnessOptions<G extends CoopRules> {
  readonly info: MinigameInfo;
  readonly adapter: BotMatchAdapter<G>;
  /** Erster Eintrag: Dauerdrücken (`dauerDruecker`). */
  readonly intruders: readonly KitIntruder<G>[];
  readonly ciSeeds?: number;
}

export function coopHarness<G extends CoopRules>(options: CoopHarnessOptions<G>): CoopHarness {
  const { adapter, info, intruders } = options;
  return {
    id: info.id,
    intruders: intruders.map(({ id, label }) => ({ id, label })),
    ciSeeds: options.ciSeeds ?? 60,
    play(seats, seed) {
      const slots = ([1, 2, 3, 4] as const).slice(0, seats.length);
      const game = adapter.create(slots, createMinigameRng(seed), info.durationMs);
      const players = slots.map((slot, index) => {
        const seat = seats[index];
        const rng = createMinigameRng(seed * 31 + slot);
        const normal = adapter.bot(slot, KIT_SKILL_PROFILES[seat?.skill ?? 'normal'], rng);
        const intruder = intruders.find((entry) => entry.id === seat?.strategy);
        const bot = intruder ? intruder.bot(slot, rng, normal) : normal;
        const line = seat?.delaySteps ? delayed(seat.delaySteps) : null;
        return { slot, bot, line, away: seat?.away === true };
      });
      const maxSteps = Math.ceil((info.durationMs / 1000 / STEP_S) * 2) + 60;
      for (let step = 0; step < maxSteps && !adapter.finished(game); step++) {
        for (const { away, bot, line, slot } of players) {
          if (away) continue;
          const action = bot.act(game);
          const sent = line ? line(action) : action;
          if (sent) adapter.apply(game, slot, sent);
        }
        adapter.step(game, STEP_S);
      }
      const scores = adapter.scores(game);
      const places = rankByScore(
        slots.map((slot, index) => ({ slot, score: scores[index] ?? 0 })),
        info.scoring,
      );
      const { shared, tier } = game;
      const coins = slots.map((slot) => {
        const place = places.find((entry) => entry.slot === slot)?.place ?? 4;
        return ((REWARDS[place - 1] ?? 0) * tier) / KOOP_MAX_TIER;
      });
      return { tier, shared, scores, coins };
    },
  };
}

export interface CoopReport {
  readonly id: string;
  readonly seeds: number;
  /** Mittlere Stufe zu zweit, zu dritt und zu viert, alle „Normal“. */
  readonly tiers: readonly [number, number, number];
  /** Verteilung der Stufen 0–3 zu viert. */
  readonly spread: readonly [number, number, number, number];
  /** Mittlere Stufe mit vier Neulingen und mit vier Profis. */
  readonly easy: number;
  readonly hard: number;
  /** Eine von vier Personen tut nichts: ihre Münzen im Verhältnis zum Mitspielen und die Stufe. */
  readonly awayCoins: number;
  readonly awayTier: number;
  /** Münzen eines Eindringlings im Verhältnis zum normalen Spiel. */
  readonly intruders: readonly { readonly label: string; readonly factor: number }[];
  /** Punkteanteil mit 100 ms langsamer Leitung im Verhältnis zum fairen Anteil. */
  readonly slow: number;
  /** Mittlerer gemeinsamer Stand zu zweit, zu dritt, zu viert, mit Neulingen, mit Profis. */
  readonly shared: readonly number[];
  readonly ms: number;
}

export function measureCoop(harness: CoopHarness, seeds: number = harness.ciSeeds): CoopReport {
  const started = performance.now();
  const normal: CoopSeat = { skill: 'normal' };
  /** Partien mit `odd` auf reihum wechselndem Platz, sonst alle `rest`. */
  const table = (players: number, rest: CoopSeat = normal, odd: CoopSeat = rest) => {
    const spread: [number, number, number, number] = [0, 0, 0, 0];
    let [coins, share, shared, tiers] = [0, 0, 0, 0];
    for (let seed = 1; seed <= seeds; seed++) {
      const seat = seed % players;
      const match = harness.play(
        Array.from({ length: players }, (_, index) => (index === seat ? odd : rest)),
        seed,
      );
      spread[Math.min(3, match.tier) as 0 | 1 | 2 | 3] += 1 / seeds;
      tiers += match.tier;
      shared += match.shared;
      coins += match.coins[seat] ?? 0;
      const all = match.scores.reduce((sum, score) => sum + score, 0);
      share += ((match.scores[seat] ?? 0) / Math.max(1, all)) * players;
    }
    const mean = (sum: number) => sum / seeds;
    return {
      spread,
      tier: mean(tiers),
      coins: mean(coins),
      share: mean(share),
      shared: mean(shared),
    };
  };
  const [two, three, four] = [table(2), table(3), table(4)];
  const worth = Math.max(0.01, four.coins);
  const [easy, hard] = [table(4, { skill: 'neuling' }), table(4, { skill: 'profi' })];
  const away = table(4, normal, { ...normal, away: true });
  return {
    id: harness.id,
    seeds,
    tiers: [two.tier, three.tier, four.tier],
    spread: four.spread,
    easy: easy.tier,
    hard: hard.tier,
    awayCoins: away.coins / worth,
    awayTier: away.tier,
    intruders: harness.intruders.map(({ id, label }) => ({
      label,
      factor: table(4, normal, { ...normal, strategy: id }).coins / worth,
    })),
    slow: table(4, normal, { ...normal, delaySteps: SLOW_STEPS }).share,
    shared: [two, three, four, easy, hard].map(({ shared }) => shared),
    ms: performance.now() - started,
  };
}

/** Schwellen je Kennzahl; Begründung in `docs/minigames/pruefungen.md`. */
export const COOP_THRESHOLDS = {
  /** Mittlere Stufe unter Normalen: erreichbar, aber nicht geschenkt. */
  tier: [1.2, 2.7],
  /** Keine Stufe kommt fast immer. */
  maxSameTier: 0.85,
  /** Vier Neulinge gehen selten leer aus, Profis schaffen mehr als sie. */
  minEasy: 0.6,
  minSkill: 0.25,
  /** Nichts tun bringt höchstens halb so viele Münzen wie mitspielen … */
  maxAwayCoins: 0.5,
  /** … und die anderen drei können trotzdem etwas schaffen. */
  minAwayTier: 0.5,
  maxIntruder: 1.4,
  minSlow: 0.6,
} as const;

/** Verstöße; vom Mittel wird das Rauschen der Stichprobe abgezogen. */
export function checkCoop(report: CoopReport): string[] {
  const t = COOP_THRESHOLDS;
  const noise = 1 / Math.sqrt(report.seeds);
  const found: string[] = [];
  const add = (text: string, value: number) => found.push(`${text}: ${value.toFixed(2)}`);
  for (const [index, tier] of report.tiers.entries()) {
    const crew = `zu ${['zweit', 'dritt', 'viert'][index] ?? '?'}`;
    if (tier + noise < t.tier[0]) add(`Ziel ${crew} zu schwer`, tier);
    if (tier - noise > t.tier[1]) add(`Ziel ${crew} geschenkt`, tier);
  }
  const same = Math.max(...report.spread);
  if (same - noise > t.maxSameTier) add('fast immer dieselbe Stufe', same);
  if (report.easy + noise < t.minEasy) add('Neulinge schaffen nichts', report.easy);
  if (report.hard - report.easy + noise < t.minSkill)
    add('Können bringt die Gruppe nicht weiter', report.hard - report.easy);
  if (report.awayCoins - noise > t.maxAwayCoins) add('Nichtstun lohnt sich', report.awayCoins);
  if (report.awayTier + noise < t.minAwayTier)
    add('eine Person fehlt, alle sind verloren', report.awayTier);
  for (const { factor, label } of report.intruders)
    if (factor - noise * 1.5 > t.maxIntruder) add(`„${label}“ ist dominant`, factor);
  if (report.slow < t.minSlow) add('langsame Leitung verliert', report.slow);
  return found;
}

const pct = (value: number) => `${String(Math.round(value * 100))} %`;
const num = (value: number, digits = 1) => value.toFixed(digits).replace('.', ',');

/** Bericht als Markdown-Tabelle (eine Zeile je Spiel). */
export function coopTable(reports: readonly CoopReport[]): string {
  const t = COOP_THRESHOLDS;
  const line = (cells: readonly string[]) => `| ${cells.join(' | ')} |`;
  const headers = [
    'Spiel',
    'Seeds',
    `Stufe zu zweit / dritt / viert (${num(t.tier[0])}–${num(t.tier[1])})`,
    'Stufe 0 / 1 / 2 / 3 zu viert',
    `Neulinge / Profis (Abstand ≥ ${num(t.minSkill, 2)})`,
    `Eine Person untätig: Münzen (≤ ${pct(t.maxAwayCoins)}) / Stufe (≥ ${num(t.minAwayTier)})`,
    `Eindringling max. in Münzen (≤ ${num(t.maxIntruder, 2)})`,
    `Langsame Leitung (≥ ${num(t.minSlow, 2)})`,
  ];
  const rows = reports.map((report) => {
    const worst = [...report.intruders].sort((a, b) => b.factor - a.factor)[0];
    return line([
      report.id,
      String(report.seeds),
      report.tiers.map((tier) => num(tier)).join(' / '),
      report.spread.map(pct).join(' / '),
      `${num(report.easy)} / ${num(report.hard)}`,
      `${pct(report.awayCoins)} / ${num(report.awayTier)}`,
      worst ? `${num(worst.factor, 2)} (${worst.label})` : '–',
      num(report.slow, 2),
    ]);
  });
  return [line(headers), line(headers.map(() => '---')), ...rows].join('\n');
}
