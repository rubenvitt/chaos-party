/**
 * Bot-Fairness für „Zwei gegen zwei“ (CHAOS-111, README §5.2), Gegenstück zu `soloFairness.ts`:
 * gewertet wird nach Seiten, die Aufstellung wechselt je Seed. Beide Seiten spielen dieselbe
 * Rolle, darum zählen hier andere Fragen: Ist eine Hälfte des Felds im Vorteil? Hat die Person
 * eine Chance, die zu dritt allein spielt? Läuft das Spiel weiter, wenn jemand das Handy weglegt?
 * Die Schwellen begründet `docs/minigames/pruefungen.md`. Rein, ohne Babylon.
 */
import type {
  BotMatchAdapter,
  Crews,
  KitIntruder,
  PairRules,
  Side,
} from '@chaos-party/minigame-kit';
import type { PairLogicClass } from '@chaos-party/minigame-kit/babylon';
import { createMinigameRng, type MinigameInfo, type Slot } from '@chaos-party/minigame-sdk';
import { LeadCounter, relativeGap, wilsonInterval, type FairnessSkill } from './fairness.ts';
import { KIT_SKILL_PROFILES } from './kitHarness.ts';
import { delayed, type SoloSeat } from './soloFairness.ts';

const STEP_S = 1 / 60;
/** 100 ms auf einer Strecke (wie `latency.test.ts`). */
const SLOW_STEPS = 6;

/** Sitz am Tisch: wie bei `SoloSeat`; `away` legt das Handy weg und tut nichts. */
export interface PairSeat extends SoloSeat {
  readonly away?: boolean;
}

export interface PairMatch {
  readonly sides: readonly [number, number];
  readonly winner: Side | null;
  readonly leadChanges: number;
  readonly scores: readonly number[];
}

export interface PairHarness {
  readonly id: string;
  readonly intruders: readonly { readonly id: string; readonly label: string }[];
  readonly ciSeeds: number;
  /** Begründete Ausnahmen (Text auch im Katalog). */
  readonly exceptions?: readonly { readonly metric: PairMetric; readonly reason: string }[];
  /** Sitze der ersten und der zweiten Seite. */
  play(sides: readonly [readonly PairSeat[], readonly PairSeat[]], seed: number): PairMatch;
}

export interface PairHarnessOptions<G extends PairRules> {
  readonly info: MinigameInfo;
  readonly Logic: PairLogicClass<G>;
  readonly adapter: BotMatchAdapter<G>;
  /** Erster Eintrag: Dauerdrücken (`dauerDruecker`). */
  readonly intruders: readonly KitIntruder<G>[];
  readonly ciSeeds?: number;
  readonly exceptions?: PairHarness['exceptions'];
}

export function pairHarness<G extends PairRules>(options: PairHarnessOptions<G>): PairHarness {
  const { adapter, exceptions, info, intruders, Logic } = options;
  return {
    id: info.id,
    intruders: intruders.map(({ id, label }) => ({ id, label })),
    ciSeeds: options.ciSeeds ?? 60,
    ...(exceptions ? { exceptions } : {}),
    play([first, second], seed) {
      const seats = [...first, ...second];
      const all = ([1, 2, 3, 4] as const).slice(0, seats.length);
      // Wer mit wem spielt, wechselt je Seed.
      const drawn = all.map((_, index): Slot => all[(index + seed) % all.length] ?? 1);
      const crews: Crews = [drawn.slice(0, first.length), drawn.slice(first.length)];
      const game = new Logic(all, createMinigameRng(seed), info.durationMs, crews);
      const players = drawn.map((slot, index) => {
        const seat = seats[index];
        const rng = createMinigameRng(seed * 31 + slot);
        const normal = adapter.bot(slot, KIT_SKILL_PROFILES[seat?.skill ?? 'normal'], rng);
        const intruder = intruders.find((entry) => entry.id === seat?.strategy);
        const bot = intruder ? intruder.bot(slot, rng, normal) : normal;
        const line = seat?.delaySteps ? delayed(seat.delaySteps) : null;
        return { slot, bot, line, away: seat?.away === true };
      });
      // Wie im Spiel handeln alle in der Reihenfolge der Plätze, nicht nach Seiten.
      players.sort((a, b) => a.slot - b.slot);
      const lead = new LeadCounter();
      const maxSteps = Math.ceil((info.durationMs / 1000 / STEP_S) * 2) + 60;
      for (let step = 0; step < maxSteps && !adapter.finished(game); step++) {
        for (const { away, bot, line, slot } of players) {
          if (away) continue;
          const action = bot.act(game);
          const sent = line ? line(action) : action;
          if (sent) adapter.apply(game, slot, sent);
        }
        adapter.step(game, STEP_S);
        lead.update(game.sides);
      }
      const { sides, winner } = game;
      return { sides, winner, leadChanges: lead.changes, scores: adapter.scores(game) };
    },
  };
}

export type PairMetric =
  | 'firstSide'
  | 'alone'
  | 'aloneLevels'
  | 'duel'
  | 'ties'
  | 'gap'
  | 'leadChanges'
  | 'skill'
  | 'away'
  | 'intruder';

export interface PairReport {
  readonly id: string;
  readonly seeds: number;
  /** Siegquote der ersten Seite zu viert und zu zweit; Unentschieden zählen halb. */
  readonly firstSide: number;
  readonly duel: number;
  /** Siegquote der Person, die zu dritt allein spielt: normal, unter Neulingen, unter Profis. */
  readonly alone: number;
  readonly aloneEasy: number;
  readonly aloneHard: number;
  readonly ties: number;
  readonly gap: number;
  readonly leadChanges: number;
  /** Wie viel Können bewegt: Siegquote mit zwei Profis minus mit zwei Neulingen. */
  readonly skill: number;
  /** Eine Person tut nichts: Siegquote ihrer Seite und deren Punkteanteil zum normalen. */
  readonly awayWins: number;
  readonly awayShare: number;
  readonly intruders: readonly { readonly label: string; readonly factor: number }[];
  /** Eine Person ist 100 ms später dran: Punkteanteil ihrer Seite im Verhältnis zum normalen. */
  readonly slow: number;
  readonly ms: number;
}

export function measurePair(harness: PairHarness, seeds: number = harness.ciSeeds): PairReport {
  const started = performance.now();
  /** Spielt `count` Partien; `sides` reihum vertauscht, damit die Feldhälfte nicht mitzählt. */
  const table = (ours: readonly PairSeat[], theirs: readonly PairSeat[], swap = true) => {
    let [wins, ties, gap, leadChanges, share] = [0, 0, 0, 0, 0];
    for (let seed = 1; seed <= seeds; seed++) {
      const flipped = swap && seed % 2 === 0;
      const match = harness.play(flipped ? [theirs, ours] : [ours, theirs], seed);
      const us = flipped ? 1 : 0;
      if (match.winner === us) wins++;
      if (match.winner === null) ties++;
      gap += relativeGap(match.sides, 'higher');
      leadChanges += match.leadChanges;
      share += match.sides[us] / Math.max(1, match.sides[0] + match.sides[1]);
    }
    return {
      wins: (wins + ties / 2) / seeds,
      ties: ties / seeds,
      gap: gap / seeds,
      leadChanges: leadChanges / seeds,
      share: share / seeds,
    };
  };
  const one = (skill: FairnessSkill = 'normal'): PairSeat => ({ skill });
  const two = (skill: FairnessSkill = 'normal') => [one(skill), one(skill)];
  const four = table(two(), two(), false);
  const away = table([one(), { skill: 'normal', away: true }], two());
  const slow = table([one(), { skill: 'normal', delaySteps: SLOW_STEPS }], two());
  return {
    id: harness.id,
    seeds,
    firstSide: four.wins,
    duel: table([one()], [one()], false).wins,
    // Wie im echten Spiel ist die Einzelperson immer die erste Seite.
    alone: table([one()], two(), false).wins,
    aloneEasy: table([one('neuling')], two('neuling'), false).wins,
    aloneHard: table([one('profi')], two('profi'), false).wins,
    ties: four.ties,
    gap: four.gap,
    leadChanges: four.leadChanges,
    skill: table(two('profi'), two()).wins - table(two('neuling'), two()).wins,
    awayWins: away.wins,
    awayShare: away.share * 2,
    intruders: harness.intruders.map(({ id, label }) => ({
      label,
      factor: table([one(), { skill: 'normal', strategy: id }], two()).wins * 2,
    })),
    slow: slow.share * 2,
    ms: performance.now() - started,
  };
}

/** Schwellen je Kennzahl; Begründung in `docs/minigames/pruefungen.md`. */
export const PAIR_THRESHOLDS = {
  /** Beide Hälften des Felds sind gleich gut. */
  firstSide: [0.4, 0.6],
  duel: [0.38, 0.62],
  /** Allein gegen zwei, wie bei „Einer gegen alle“ zu dritt. */
  alone: [0.3, 0.65],
  aloneEasy: [0.2, 0.8],
  aloneHard: [0.2, 0.8],
  maxTies: 0.25,
  maxGap: 0.45,
  minLeadChanges: 1,
  minSkill: 0.1,
  /** Mit einer Person, die nichts tut: selten ein Sieg, aber das Spiel läuft weiter. */
  maxAwayWins: 0.45,
  minAwayShare: 0.25,
  maxIntruder: 1.5,
} as const;

/** Verstöße; Quoten erst, wenn der ganze 95-%-Bereich jenseits der Schwelle liegt. */
export function checkPair(
  report: PairReport,
  exceptions: PairHarness['exceptions'] = [],
): string[] {
  const t = PAIR_THRESHOLDS;
  const n = report.seeds;
  const found: { metric: PairMetric; text: string }[] = [];
  const add = (metric: PairMetric, value: number, text: string) =>
    found.push({ metric, text: `${text}: ${value.toFixed(2)}` });
  const range = (field: 'firstSide' | 'duel' | 'alone' | 'aloneEasy' | 'aloneHard') => {
    const { low, high } = wilsonInterval(report[field], n);
    const metric = field === 'aloneEasy' || field === 'aloneHard' ? 'aloneLevels' : field;
    if (high < t[field][0]) add(metric, report[field], `${field}: erste Seite zu schwach`);
    if (low > t[field][1]) add(metric, report[field], `${field}: erste Seite zu stark`);
  };
  for (const field of ['firstSide', 'duel', 'alone', 'aloneEasy', 'aloneHard'] as const)
    range(field);
  if (wilsonInterval(report.ties, n).low > t.maxTies) add('ties', report.ties, 'zu oft Remis');
  if (report.gap > t.maxGap) add('gap', report.gap, 'zu einseitig');
  if (report.leadChanges < t.minLeadChanges)
    add('leadChanges', report.leadChanges, 'zu früh entschieden');
  // Differenz zweier Quoten: Rauschen der Stichprobe abziehen.
  const noise = 1 / Math.sqrt(n);
  if (report.skill + noise < t.minSkill) add('skill', report.skill, 'Können zählt nicht');
  if (wilsonInterval(report.awayWins, n).low > t.maxAwayWins)
    add('away', report.awayWins, 'Mitspielen lohnt sich nicht');
  if (report.awayShare < t.minAwayShare)
    add('away', report.awayShare, 'steht still, wenn jemand nichts tut');
  for (const { factor, label } of report.intruders)
    if (factor - noise * 1.5 > t.maxIntruder) add('intruder', factor, `„${label}“ ist dominant`);
  return found
    .filter(({ metric }) => !exceptions.some((entry) => entry.metric === metric))
    .map(({ text }) => text);
}

const pct = (value: number) => `${String(Math.round(value * 100))} %`;
const num = (value: number, digits = 1) => value.toFixed(digits).replace('.', ',');

/** Bericht als Markdown-Tabelle (eine Zeile je Spiel). */
export function pairTable(reports: readonly PairReport[]): string {
  const t = PAIR_THRESHOLDS;
  const range = ([low, high]: readonly [number, number]) => `${pct(low)}–${pct(high)}`;
  const line = (cells: readonly string[]) => `| ${cells.join(' | ')} |`;
  const headers = [
    'Spiel',
    'Seeds',
    `Erste Seite 2 gegen 2 (${range(t.firstSide)})`,
    `1 gegen 1 (${range(t.duel)})`,
    `Allein gegen 2 (${range(t.alone)})`,
    `unter Neulingen / Profis (${range(t.aloneEasy)})`,
    `Remis (≤ ${pct(t.maxTies)})`,
    `Abstand der Seiten (≤ ${pct(t.maxGap)})`,
    `Führungswechsel (≥ ${num(t.minLeadChanges)})`,
    `Können (≥ ${pct(t.minSkill)})`,
    `Eine Person untätig: Siege (≤ ${pct(t.maxAwayWins)}) / Punkte`,
    `Eindringling max. (≤ ${num(t.maxIntruder, 2)})`,
    'Langsame Leitung',
  ];
  const rows = reports.map((report) => {
    const worst = [...report.intruders].sort((a, b) => b.factor - a.factor)[0];
    return line([
      report.id,
      String(report.seeds),
      pct(report.firstSide),
      pct(report.duel),
      pct(report.alone),
      `${pct(report.aloneEasy)} / ${pct(report.aloneHard)}`,
      pct(report.ties),
      pct(report.gap),
      num(report.leadChanges),
      pct(report.skill),
      `${pct(report.awayWins)} / ${num(report.awayShare, 2)}`,
      worst ? `${num(worst.factor, 2)} (${worst.label})` : '–',
      num(report.slow, 2),
    ]);
  });
  return [line(headers), line(headers.map(() => '---')), ...rows].join('\n');
}
