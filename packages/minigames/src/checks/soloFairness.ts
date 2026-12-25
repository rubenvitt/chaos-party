/**
 * Bot-Fairness für „Einer gegen alle“ (CHAOS-110, README §5.2): Die festen Tische aus
 * `fairness.ts` rechnen jeden gegen jeden und passen hier nicht. Gewertet wird nach Seiten, der
 * Platz der Einzelnen wechselt je Seed.
 *
 * Tische: vier, drei und zwei gleich starke Bots (Siegquote der Einzelnen), dazu Können und
 * Eindringlinge in beiden Rollen gegen drei bzw. an der Seite von zwei normalen Bots. Die
 * Schwellen begründet `docs/minigames/pruefungen.md`. Rein, ohne Babylon.
 */
import {
  type BotAction,
  type BotMatchAdapter,
  type KitIntruder,
  type SoloRules,
} from '@chaos-party/minigame-kit';
import type { SoloLogicClass } from '@chaos-party/minigame-kit/babylon';
import { createMinigameRng, type MinigameInfo, type Slot } from '@chaos-party/minigame-sdk';
import { LeadCounter, relativeGap, wilsonInterval, type FairnessSeat } from './fairness.ts';
import { KIT_SKILL_PROFILES } from './kitHarness.ts';

const STEP_S = 1 / 60;

export interface SoloMatch {
  /** Summe der Einzelnen und Summe der anderen. */
  readonly sides: readonly [number, number];
  readonly winner: 0 | 1 | null;
  readonly leadChanges: number;
  readonly scores: readonly number[];
}

/** Sitz am Tisch: Können, Strategie und optional eine langsamere Leitung (Schritte). */
export interface SoloSeat extends FairnessSeat {
  readonly delaySteps?: number;
}

/** Was ein Spiel „Einer gegen alle“ für die Prüfung mitbringt. */
export interface SoloHarness {
  readonly id: string;
  readonly intruders: readonly { readonly id: string; readonly label: string }[];
  readonly ciSeeds: number;
  /** Begründete Ausnahmen (Text auch im Katalog). */
  readonly exceptions?: readonly { readonly metric: SoloMetric; readonly reason: string }[];
  /** `solo` = Sitz der Einzelnen (0-basiert). */
  play(seats: readonly SoloSeat[], solo: number, seed: number): SoloMatch;
}

export interface SoloHarnessOptions<G extends SoloRules> {
  readonly info: MinigameInfo;
  readonly Logic: SoloLogicClass<G>;
  readonly adapter: BotMatchAdapter<G>;
  /** Erster Eintrag: Dauerdrücken (`dauerDruecker`). */
  readonly intruders: readonly KitIntruder<G>[];
  readonly ciSeeds?: number;
  readonly exceptions?: SoloHarness['exceptions'];
}

/** Verzögert die Aktionen eines Sitzes um feste Schritte (langsamere Leitung). */
export function delayed(steps: number): (action: BotAction | null) => BotAction | null {
  const queue: { readonly at: number; readonly action: BotAction }[] = [];
  let step = 0;
  return (action) => {
    step++;
    if (action) queue.push({ at: step + steps, action });
    return (queue[0]?.at ?? Infinity) <= step ? (queue.shift()?.action ?? null) : null;
  };
}

export function soloHarness<G extends SoloRules>(options: SoloHarnessOptions<G>): SoloHarness {
  const { adapter, exceptions, info, intruders, Logic } = options;
  return {
    id: info.id,
    intruders: intruders.map(({ id, label }) => ({ id, label })),
    ciSeeds: options.ciSeeds ?? 60,
    ...(exceptions ? { exceptions } : {}),
    play(seats, solo, seed) {
      const slots = ([1, 2, 3, 4] as const).slice(0, seats.length);
      const soloSlot: Slot = slots[solo] ?? 1;
      const game = new Logic(slots, createMinigameRng(seed), info.durationMs, soloSlot);
      const players = slots.map((slot, index) => {
        const seat = seats[index];
        const rng = createMinigameRng(seed * 31 + slot);
        const normal = adapter.bot(slot, KIT_SKILL_PROFILES[seat?.skill ?? 'normal'], rng);
        const intruder = intruders.find((entry) => entry.id === seat?.strategy);
        const bot = intruder ? intruder.bot(slot, rng, normal) : normal;
        return { slot, bot, line: seat?.delaySteps ? delayed(seat.delaySteps) : null };
      });
      const lead = new LeadCounter();
      const maxSteps = Math.ceil((info.durationMs / 1000 / STEP_S) * 2) + 60;
      for (let step = 0; step < maxSteps && !adapter.finished(game); step++) {
        for (const { bot, line, slot } of players) {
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

export type SoloMetric =
  | 'soloVsThree'
  | 'soloVsTwo'
  | 'soloVsOne'
  | 'ties'
  | 'gap'
  | 'leadChanges'
  | 'soloSkill'
  | 'restSkill'
  | 'intruder';

export interface SoloReport {
  readonly id: string;
  readonly seeds: number;
  /** Siegquote der Einzelnen gegen drei, zwei und eine Person; Unentschieden halb. */
  readonly soloVsThree: number;
  readonly soloVsTwo: number;
  readonly soloVsOne: number;
  /** Tisch zu viert: Anteil Unentschieden, mittlerer Abstand der Seiten, Führungswechsel. */
  readonly ties: number;
  readonly gap: number;
  readonly leadChanges: number;
  /** Wie viel Können bewegt: Siegquote mit Profi minus mit Neuling, je Rolle. */
  readonly soloSkill: number;
  readonly restSkill: number;
  /** Eindringling in der jeweiligen Rolle: Siegquote seiner Seite im Verhältnis zur normalen. */
  readonly intruders: readonly {
    readonly label: string;
    readonly role: 'allein' | 'zu dritt';
    readonly factor: number;
  }[];
  /**
   * Eine Person mit 100 ms langsamerer Leitung: Anteil ihrer Seite an allen Punkten im Verhältnis
   * zum normalen, je Rolle. Die Siegquote taugt dafür nicht: Beide Seiten sammeln viele Punkte
   * und liegen eng beieinander, darum kippt sie schon bei kleinen Unterschieden ganz.
   */
  readonly slowSolo: number;
  readonly slowRest: number;
  readonly ms: number;
}

/** 100 ms auf einer Strecke (wie `latency.test.ts`). */
const SLOW_STEPS = 6;

export function measureSolo(
  harness: SoloHarness,
  seeds: number = harness.ciSeeds,
  latency = true,
): SoloReport {
  const started = performance.now();
  let last = { ties: 0, gap: 0, leadChanges: 0 };
  /** Mittlerer Anteil der Einzelnen an allen Punkten der letzten Tischrunde. */
  let share = 0;
  /** Siegquote der Einzelnen, wenn sie `solo` spielt und `rest` je anderem Platz (Index 0–2). */
  const table = (
    players: number,
    solo: SoloSeat,
    rest: (index: number) => SoloSeat,
    count = seeds,
  ): number => {
    let [wins, ties, gap, leadChanges, part] = [0, 0, 0, 0, 0];
    for (let seed = 1; seed <= count; seed++) {
      const seat = seed % players;
      let other = 0;
      const seats = Array.from({ length: players }, (_, i) => (i === seat ? solo : rest(other++)));
      const match = harness.play(seats, seat, seed);
      if (match.winner === 0) wins++;
      if (match.winner === null) ties++;
      gap += relativeGap(match.sides, 'higher');
      leadChanges += match.leadChanges;
      part += match.sides[0] / Math.max(1, match.sides[0] + match.sides[1]);
    }
    share = part / count;
    last = { ties: ties / count, gap: gap / count, leadChanges: leadChanges / count };
    return (wins + ties / 2) / count;
  };
  const normal: SoloSeat = { skill: 'normal' };
  const all = (seat: SoloSeat) => () => seat;
  const one = (seat: SoloSeat) => (index: number) => (index === 0 ? seat : normal);

  const soloVsThree = table(4, normal, all(normal));
  const four = last;
  const fair = share;
  const keptSolo = () => share / Math.max(0.01, fair);
  const keptRest = () => (1 - share) / Math.max(0.01, 1 - fair);
  const factor = (solo: number, role: 0 | 1) =>
    role === 0 ? solo / Math.max(0.01, soloVsThree) : (1 - solo) / Math.max(0.01, 1 - soloVsThree);
  const slow: SoloSeat = { skill: 'normal', delaySteps: SLOW_STEPS };
  return {
    id: harness.id,
    seeds,
    soloVsThree,
    soloVsTwo: table(3, normal, all(normal)),
    soloVsOne: table(2, normal, all(normal)),
    ...four,
    soloSkill:
      table(4, { skill: 'profi' }, all(normal)) - table(4, { skill: 'neuling' }, all(normal)),
    restSkill:
      table(4, normal, all({ skill: 'neuling' })) - table(4, normal, all({ skill: 'profi' })),
    intruders: harness.intruders.flatMap(({ id, label }) => {
      const seat: SoloSeat = { skill: 'normal', strategy: id };
      return [
        { label, role: 'allein' as const, factor: factor(table(4, seat, all(normal)), 0) },
        { label, role: 'zu dritt' as const, factor: factor(table(4, normal, one(seat)), 1) },
      ];
    }),
    slowSolo: latency ? (table(4, slow, all(normal)), keptSolo()) : 1,
    slowRest: latency ? (table(4, normal, one(slow)), keptRest()) : 1,
    ms: performance.now() - started,
  };
}

/** Schwellen je Kennzahl; Begründung in `docs/minigames/pruefungen.md`. */
export const SOLO_THRESHOLDS = {
  /** Akzeptanzkriterium CHAOS-110: Die Einzelne gewinnt gegen drei in 35–55 % der Partien. */
  soloVsThree: [0.35, 0.55],
  /** Ersatzformen: gleiche Mitte, etwas mehr Spiel. */
  soloVsTwo: [0.3, 0.65],
  soloVsOne: [0.3, 0.7],
  maxTies: 0.25,
  maxGap: 0.45,
  minLeadChanges: 1,
  /** Können zählt in beiden Rollen. */
  minSkill: 0.1,
  maxIntruder: 1.5,
} as const;

/** Verstöße; Quoten erst, wenn der ganze 95-%-Bereich jenseits der Schwelle liegt. */
export function checkSolo(
  report: SoloReport,
  exceptions: SoloHarness['exceptions'] = [],
): string[] {
  const t = SOLO_THRESHOLDS;
  const n = report.seeds;
  const found: { metric: SoloMetric; text: string }[] = [];
  const add = (metric: SoloMetric, value: number, text: string) =>
    found.push({ metric, text: `${text}: ${value.toFixed(2)}` });
  for (const metric of ['soloVsThree', 'soloVsTwo', 'soloVsOne'] as const) {
    const { low, high } = wilsonInterval(report[metric], n);
    if (high < t[metric][0]) add(metric, report[metric], `${metric}: allein zu schwach`);
    if (low > t[metric][1]) add(metric, report[metric], `${metric}: allein zu stark`);
  }
  if (wilsonInterval(report.ties, n).low > t.maxTies) add('ties', report.ties, 'zu oft Remis');
  if (report.gap > t.maxGap) add('gap', report.gap, 'zu einseitig');
  if (report.leadChanges < t.minLeadChanges)
    add('leadChanges', report.leadChanges, 'zu früh entschieden');
  // Differenz zweier Quoten: Rauschen der Stichprobe abziehen.
  const noise = 1 / Math.sqrt(n);
  if (report.soloSkill + noise < t.minSkill)
    add('soloSkill', report.soloSkill, 'Können zählt allein nicht');
  if (report.restSkill + noise < t.minSkill)
    add('restSkill', report.restSkill, 'Können zählt zu dritt nicht');
  for (const { factor, label, role } of report.intruders) {
    if (factor - noise * 1.5 > t.maxIntruder)
      add('intruder', factor, `„${label}“ (${role}) ist dominant`);
  }
  return found
    .filter(({ metric }) => !exceptions.some((entry) => entry.metric === metric))
    .map(({ text }) => text);
}

const pct = (value: number) => `${String(Math.round(value * 100))} %`;
const num = (value: number, digits = 1) => value.toFixed(digits).replace('.', ',');

/** Bericht als Markdown-Tabelle (eine Zeile je Spiel). */
export function soloTable(reports: readonly SoloReport[]): string {
  const t = SOLO_THRESHOLDS;
  const range = ([low, high]: readonly [number, number]) => `${pct(low)}–${pct(high)}`;
  const line = (cells: readonly string[]) => `| ${cells.join(' | ')} |`;
  const headers = [
    'Spiel',
    'Seeds',
    `Allein gegen 3 (${range(t.soloVsThree)})`,
    `gegen 2 (${range(t.soloVsTwo)})`,
    `gegen 1 (${range(t.soloVsOne)})`,
    `Remis (≤ ${pct(t.maxTies)})`,
    `Abstand der Seiten (≤ ${pct(t.maxGap)})`,
    `Führungswechsel (≥ ${num(t.minLeadChanges)})`,
    `Können allein / zu dritt (≥ ${pct(t.minSkill)})`,
    `Eindringling max. (≤ ${num(t.maxIntruder, 2)})`,
    'Langsame Leitung allein / zu dritt',
  ];
  const rows = reports.map((report) => {
    const worst = [...report.intruders].sort((a, b) => b.factor - a.factor)[0];
    return line([
      report.id,
      String(report.seeds),
      pct(report.soloVsThree),
      pct(report.soloVsTwo),
      pct(report.soloVsOne),
      pct(report.ties),
      pct(report.gap),
      num(report.leadChanges),
      `${pct(report.soloSkill)} / ${pct(report.restSkill)}`,
      worst ? `${num(worst.factor, 2)} (${worst.label}, ${worst.role})` : '–',
      `${num(report.slowSolo, 2)} / ${num(report.slowRest, 2)}`,
    ]);
  });
  return [line(headers), line(headers.map(() => '---')), ...rows].join('\n');
}
