/**
 * Bot-Profile und Bot-Partien (rein, aus den Arcade-Prototypen von EXP-005 herausgelöst).
 *
 * Jedes Spiel schreibt seinen Bot selbst (was ein guter Zug ist, weiß nur das Spiel), aber
 * über dieselbe Schnittstelle `MinigameBot` und mit denselben Profilen. `runBotMatch` spielt
 * damit eine ganze Runde auf der reinen Logik und liefert ein `GameRecord`; `matchMetrics`
 * fasst viele Runden zu den Kennzahlen der Fairness-Messung zusammen (EXP-005/EXP-016).
 *
 * Werte sind Annahmen für Couch-Spieler (Reaktionszeit inkl. Bildschirm/Funk-Latenz), nicht
 * gemessen. Zahlen aus Bot-Partien sind Näherungen, kein Beweis für Spaß.
 */
import {
  createMinigameRng,
  lerpStrength,
  NEUTRAL_BOT_STYLE,
  type MinigameBotDriver,
  type MinigameBotOptions,
  type MinigameBotStyle,
  type MinigameInput,
  type MinigameRng,
  type Slot,
} from '@chaos-party/minigame-sdk';
import { insideBounds, type Bounds, type Point } from './geometry.ts';
import { LeadTracker } from './scoreboard.ts';

export interface BotProfile {
  readonly name: string;
  /** Mittlere Reaktionszeit (ms) auf ein neues Signal. */
  readonly reactionMs: number;
  /** Lenkungsungenauigkeit (Radiant, Standardabweichung). */
  readonly aimNoise: number;
  /** Zeitfehler beim Takt-Drücken (ms, Standardabweichung). */
  readonly timingSdMs: number;
  /** Wahrscheinlichkeit, auf eine Finte hereinzufallen / zu früh zu drücken. */
  readonly falseStart: number;
  /** Wahrscheinlichkeit, eine Gefahr rechtzeitig zu bemerken. */
  readonly awareness: number;
  /** Wahrscheinlichkeit, das beste statt eines zufälligen Ziels zu wählen. */
  readonly judgement: number;
  /** Wahrscheinlichkeit für einen Aussetzer (Takt verpasst, Knopf nicht gedrückt). */
  readonly lapse: number;
  /**
   * Wahrscheinlichkeit, statt des eigenen Vorteils der Führung zu schaden (rempeln, Gefahr
   * auf sie lenken). Fehlt = 0; nur der Störenfried hat einen hohen Wert. Jedes Spiel
   * entscheidet, was das heißt.
   */
  readonly mischief?: number;
}

/**
 * Die gemeinsamen Profile. Neuling, Normal und Profi bilden die Spanne der Fairness-Messung,
 * Gut füllt bei vier Bots auf, der Störenfried spielt mittelmäßig, aber gegen die Führung
 * (Eindringling-Test gegen Dauerdrücken und Hetzjagd).
 */
export const BOT_PROFILES = {
  profi: {
    name: 'Profi',
    reactionMs: 230,
    aimNoise: 0.05,
    timingSdMs: 35,
    falseStart: 0.06,
    awareness: 0.95,
    judgement: 0.9,
    lapse: 0.02,
    mischief: 0,
  },
  gut: {
    name: 'Gut',
    reactionMs: 310,
    aimNoise: 0.1,
    timingSdMs: 55,
    falseStart: 0.12,
    awareness: 0.85,
    judgement: 0.75,
    lapse: 0.04,
    mischief: 0,
  },
  normal: {
    name: 'Normal',
    reactionMs: 400,
    aimNoise: 0.18,
    timingSdMs: 80,
    falseStart: 0.2,
    awareness: 0.7,
    judgement: 0.6,
    lapse: 0.07,
    mischief: 0,
  },
  neuling: {
    name: 'Neuling',
    reactionMs: 560,
    aimNoise: 0.3,
    timingSdMs: 120,
    falseStart: 0.32,
    awareness: 0.5,
    judgement: 0.4,
    lapse: 0.12,
    mischief: 0,
  },
  stoerenfried: {
    name: 'Störenfried',
    reactionMs: 350,
    aimNoise: 0.15,
    timingSdMs: 70,
    falseStart: 0.18,
    awareness: 0.75,
    judgement: 0.6,
    lapse: 0.05,
    mischief: 0.8,
  },
} as const satisfies Record<string, BotProfile>;

export type BotProfileId = keyof typeof BOT_PROFILES;

export type PlayerCount = 2 | 3 | 4;

/**
 * Besetzung je Spielerzahl: immer der stärkste (Profi) und der schwächste (Neuling) Bot,
 * dazwischen aufgefüllt. Index 0 ist der Profi, der letzte Index der Neuling.
 */
export function lineup(players: PlayerCount): BotProfile[] {
  const { profi, gut, normal, neuling } = BOT_PROFILES;
  if (players === 2) return [profi, neuling];
  if (players === 3) return [profi, normal, neuling];
  return [profi, gut, normal, neuling];
}

/** Besetzung mit Störenfried statt des zweitbesten Bots (Eindringling-Test). */
export function lineupWithTroublemaker(players: PlayerCount): BotProfile[] {
  const base = lineup(players);
  if (base.length < 3) return [BOT_PROFILES.stoerenfried, ...base.slice(1)];
  return [base[0] ?? BOT_PROFILES.profi, BOT_PROFILES.stoerenfried, ...base.slice(2)];
}

/** Standardnormalverteilt (Box-Muller). */
export function gaussian(rng: MinigameRng): number {
  const u = Math.max(1e-9, rng.next());
  const v = rng.next();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Das Ding mit dem höchsten Wert (bei Gleichstand das erste), `undefined` ohne Dinge. */
export function bestOf<T>(items: readonly T[], worth: (item: T) => number): T | undefined {
  let best: T | undefined;
  let top = -Infinity;
  for (const item of items) {
    const value = worth(item);
    if (value > top) [best, top] = [item, value];
  }
  return best;
}

/** Log-normal um `mean` (ms) mit Streuung `sigma` (Reaktionszeiten sind rechtsschief). */
export function reactionSample(rng: MinigameRng, mean: number, sigma = 0.25): number {
  return mean * Math.exp(sigma * gaussian(rng) - (sigma * sigma) / 2);
}

/** Winkel in der x/z-Ebene → Stick (x, y = +z) mit Lenkungsrauschen des Profils. */
export function noisyStick(
  angle: number,
  profile: BotProfile,
  rng: MinigameRng,
): { x: number; y: number } {
  const noisy = angle + gaussian(rng) * profile.aimNoise;
  return { x: Math.cos(noisy), y: Math.sin(noisy) };
}

/** Stick von `from` zu `to` mit Lenkungsrauschen; näher als `stopAt` bleibt er stehen. */
export function stickTo(
  from: Point,
  to: Point,
  profile: BotProfile,
  rng: MinigameRng,
  stopAt = 0.15,
): { x: number; y: number } {
  const [dx, dz] = [to.x - from.x, to.z - from.z];
  if (Math.hypot(dx, dz) <= stopAt) return { x: 0, y: 0 };
  return noisyStick(Math.atan2(dz, dx), profile, rng);
}

/**
 * Wie `stickTo`, aber vor dem Ziel langsamer: Wer nur alle halbe Reaktionszeit neu hinschaut
 * (`KitBot.looks`), liefe sonst über kleine Ziele hinweg. `speed` = Lauftempo bei vollem Stick.
 */
export function stickOnto(
  from: Point,
  to: Point,
  profile: BotProfile,
  rng: MinigameRng,
  speed: number,
): { x: number; y: number } {
  const { x, y } = stickTo(from, to, profile, rng, 0.08);
  const reach = (speed * lookSteps(profile)) / 60;
  const pull = Math.min(1, Math.max(0.25, Math.hypot(to.x - from.x, to.z - from.z) / reach));
  return { x: x * pull, y: y * pull };
}

/**
 * Punkte, zu denen ein Bot ausweichen kann: der eigene Platz zuerst, dann `directions` Punkte im
 * Abstand `step` ringsum, soweit sie in `bounds` liegen. Wie sicher ein Punkt ist, weiß das Spiel.
 */
export function spotsAround(at: Point, step: number, bounds: Bounds, directions = 12): Point[] {
  const ring = Array.from({ length: directions }, (_, index) => {
    const angle = (index / directions) * Math.PI * 2;
    return { x: at.x + Math.cos(angle) * step, z: at.z + Math.sin(angle) * step };
  });
  return [{ x: at.x, z: at.z }, ...ring.filter(({ x, z }) => insideBounds(x, z, bounds))];
}

/**
 * Wahrnehmung eines Bots: Ein neues Ding (Socke, Signal, Gefahr) bemerkt er erst nach seiner
 * Reaktionszeit, Gefahren nur mit Wahrscheinlichkeit `awareness`.
 */
export class BotSenses<K extends string | number = number> {
  private readonly seen = new Map<K, { noticeAt: number; aware: boolean }>();

  constructor(
    private readonly profile: BotProfile,
    private readonly rng: MinigameRng,
  ) {}

  /** Neues Ding melden (mehrfach aufrufen ist harmlos). `now` in s. */
  see(id: K, now: number): void {
    if (this.seen.has(id)) return;
    this.seen.set(id, {
      noticeAt: now + reactionSample(this.rng, this.profile.reactionMs) / 1000,
      aware: this.rng.next() < this.profile.awareness,
    });
  }

  /** Bemerkt? `danger` = es ist eine Gefahr (dann zählt auch `awareness`). */
  noticed(id: K, now: number, danger = false): boolean {
    const seen = this.seen.get(id);
    if (!seen || now < seen.noticeAt) return false;
    return !danger || seen.aware;
  }

  forget(id: K): void {
    this.seen.delete(id);
  }
}

/** Was ein Bot in einem Schritt tut: Stick setzen, Knöpfe drücken/loslassen. */
export interface BotAction {
  readonly stick?: { readonly x: number; readonly y: number };
  /** Kurzer Tipp (die Laufzeit lässt sofort wieder los). */
  readonly press?: readonly ('a' | 'b')[];
  /** Drücken und halten, bis der Knopf in `release` steht. */
  readonly hold?: readonly ('a' | 'b')[];
  readonly release?: readonly ('a' | 'b')[];
}

/** Gemeinsame Bot-Schnittstelle: liest den Spielzustand, liefert eine Aktion oder nichts. */
export interface MinigameBot<G> {
  readonly slot: Slot;
  readonly profile: BotProfile;
  act(game: G): BotAction | null;
  /** Bedeutsame Entscheidungen (Zielwechsel, Knöpfe), für „wie viel zu tun“. */
  readonly decisions?: number;
}

function towardsNormal(profile: BotProfile, keep: number, keepWeak: number): BotProfile {
  const { normal } = BOT_PROFILES;
  const mix = (key: Exclude<keyof BotProfile, 'name' | 'mischief'>) => {
    const off = profile[key] - normal[key];
    const higherIsBetter = key === 'awareness' || key === 'judgement';
    const weaker = higherIsBetter ? off < 0 : off > 0;
    return normal[key] + off * (weaker ? keepWeak : keep);
  };
  return {
    ...profile,
    reactionMs: mix('reactionMs'),
    aimNoise: mix('aimNoise'),
    timingSdMs: mix('timingSdMs'),
    falseStart: mix('falseStart'),
    awareness: mix('awareness'),
    judgement: mix('judgement'),
    lapse: mix('lapse'),
  };
}

/** Schritte zwischen zwei Blicken eines Bots: halbe Reaktionszeit. */
function lookSteps(profile: BotProfile): number {
  return Math.max(3, Math.round((profile.reactionMs / 1000) * 30));
}

/**
 * Grundausstattung eines Bots (CHAOS-245): Platz, Profil, eigener Zufall und Wahrnehmung. Was ein
 * guter Zug ist, schreibt jedes Spiel in `act`.
 */
export abstract class KitBot<G> implements MinigameBot<G> {
  protected senses: BotSenses;
  private calls = 0;
  private settled = false;
  decisions = 0;

  constructor(
    readonly slot: Slot,
    public profile: BotProfile,
    protected readonly rng: MinigameRng,
  ) {
    this.senses = new BotSenses(profile, rng);
  }

  /**
   * Rückt das Profil einmalig zur Mitte (`keep` = Anteil der Stärke, der bleibt; „Normal“ bleibt
   * gleich). Für Rollen, bei denen Können viel stärker wirkt als in der Gegenrolle (CHAOS-110):
   * Sonst gewinnt unter Anfängern und unter Profis immer dieselbe Seite. `keepWeak` gilt für Werte,
   * die schlechter als „Normal“ sind: Wer etwas Fliegendem ausweicht oder es fängt, kommt ab einer
   * bestimmten Reaktionszeit fast immer zu spät, darunter hilft schneller nur noch wenig (CHAOS-265).
   */
  protected settle(keep: number, keepWeak = keep): void {
    if (this.settled) return;
    this.settled = true;
    this.profile = towardsNormal(this.profile, keep, keepWeak);
    this.senses = new BotSenses(this.profile, this.rng);
  }

  /**
   * Schaut der Bot in diesem Schritt neu hin? Je langsamer die Reaktion, desto seltener (halbe
   * Reaktionszeit). Einmal je `act` aufrufen.
   */
  protected looks(): boolean {
    return this.calls++ % lookSteps(this.profile) === 0;
  }

  abstract act(game: G): BotAction | null;
}

/** Protokoll einer simulierten Runde. `scores[i]` gehört zu Bot `i` der Besetzung. */
export interface GameRecord {
  readonly durationMs: number;
  readonly scores: readonly number[];
  /** Wie oft wechselte die alleinige Führung (Gleichstand zählt nicht als Wechsel). */
  readonly leadChanges: number;
  /** Alleiniger Führender nach 2/3 der Spielzeit (`null` bei Gleichstand). */
  readonly leaderAtTwoThirds: number | null;
  /** Bedeutsame Aktionen je Spieler (Ziele/Knöpfe), für „wie viel zu tun“. */
  readonly actions: readonly number[];
}

/** Wie `runBotMatch` ein Spiel bedient. Alles rein und deterministisch. */
export interface BotMatchAdapter<G> {
  create(slots: readonly Slot[], rng: MinigameRng, durationMs: number): G;
  bot(slot: Slot, profile: BotProfile, rng: MinigameRng): MinigameBot<G>;
  apply(game: G, slot: Slot, action: BotAction): void;
  step(game: G, dt: number): void;
  finished(game: G): boolean;
  /** Punkte je Slot in Reihenfolge der Besetzung (für Führung und Ergebnis). */
  scores(game: G): number[];
  /** Spielzeit in ms (für die Führung nach 2/3). */
  elapsedMs(game: G): number;
  /** Zusätzliche Aktionen je Slot, die der Bot nicht zählt (z. B. Hechtsprünge). */
  extraActions?(game: G, slot: Slot): number;
}

/** Fester Schritt wie in der Laufzeit (ADR-012). */
const STEP_S = 1 / 60;

/**
 * Eine ganze Runde mit Bots auf der reinen Spiellogik (1/60-s-Schritte wie die Laufzeit).
 * Bot `i` bekommt den Zufall `seed × 31 + slot` (wie in EXP-005).
 */
export function runBotMatch<G>(
  adapter: BotMatchAdapter<G>,
  seed: number,
  profiles: readonly BotProfile[],
  durationMs: number,
): GameRecord {
  const slots = ([1, 2, 3, 4] as const).slice(0, profiles.length);
  const game = adapter.create(slots, createMinigameRng(seed), durationMs);
  const bots = slots.map((slot, index) =>
    adapter.bot(slot, profiles[index] ?? BOT_PROFILES.normal, createMinigameRng(seed * 31 + slot)),
  );
  const lead = new LeadTracker((durationMs * 2) / 3);
  // Notbremse: höchstens doppelte Spielzeit simulieren.
  const maxSteps = Math.ceil((durationMs / 1000 / STEP_S) * 2) + 60;
  for (let step = 0; step < maxSteps && !adapter.finished(game); step++) {
    for (const bot of bots) {
      const action = bot.act(game);
      if (action) adapter.apply(game, bot.slot, action);
    }
    adapter.step(game, STEP_S);
    lead.update(adapter.scores(game), adapter.elapsedMs(game));
  }
  return {
    durationMs,
    scores: adapter.scores(game),
    leadChanges: lead.changes,
    leaderAtTwoThirds: lead.leaderAtTwoThirds,
    actions: bots.map(
      (bot) => (bot.decisions ?? 0) + (adapter.extraActions?.(game, bot.slot) ?? 0),
    ),
  };
}

export interface MatchMetrics {
  readonly durationS: number;
  readonly winnerScore: number;
  /** Mittlerer relativer Abstand Platz 1–2: (P1 − P2) / P1. */
  readonly gap: number;
  /** Anteil Runden mit geteiltem ersten Platz. */
  readonly tieForFirst: number;
  readonly leadChanges: number;
  /** Anteil Runden, in denen der Sieger nach 2/3 der Zeit nicht allein führte. */
  readonly comeback: number;
  /** Siegquote des stärksten Bots (Index 0, Gleichstand anteilig). */
  readonly strongestWins: number;
  /** Siegquote des schwächsten Bots (letzter Index, Gleichstand anteilig). */
  readonly weakestWins: number;
  /** Aktionen je Spieler und 10 s. */
  readonly actionsPer10s: number;
}

/** Kennzahlen über viele Runden (gleiche Formeln wie EXP-005/EXP-016). */
export function matchMetrics(records: readonly GameRecord[]): MatchMetrics {
  let duration = 0;
  let winnerScore = 0;
  let gap = 0;
  let ties = 0;
  let leadChanges = 0;
  let comeback = 0;
  let strongest = 0;
  let weakest = 0;
  let actions = 0;
  for (const record of records) {
    const { scores } = record;
    const sorted = [...scores].sort((a, b) => b - a);
    const best = sorted[0] ?? 0;
    const second = sorted[1] ?? 0;
    const winners = scores.flatMap((score, index) => (score === best ? [index] : []));
    duration += record.durationMs / 1000;
    winnerScore += best;
    gap += best > 0 ? (best - second) / best : 0;
    if (winners.length > 1) ties++;
    leadChanges += record.leadChanges;
    if (record.leaderAtTwoThirds === null || !winners.includes(record.leaderAtTwoThirds)) {
      comeback++;
    }
    if (winners.includes(0)) strongest += 1 / winners.length;
    if (winners.includes(scores.length - 1)) weakest += 1 / winners.length;
    const totalActions = record.actions.reduce((sum, value) => sum + value, 0);
    actions += totalActions / scores.length / (record.durationMs / 10_000);
  }
  const n = Math.max(1, records.length);
  return {
    durationS: duration / n,
    winnerScore: winnerScore / n,
    gap: gap / n,
    tieForFirst: ties / n,
    leadChanges: leadChanges / n,
    comeback: comeback / n,
    strongestWins: strongest / n,
    weakestWins: weakest / n,
    actionsPer10s: actions / n,
  };
}

// --- KI-Spieler in echten Partien (CHAOS-180, ADR-020) ------------------------------------

/**
 * Eckwerte der Stärke für Spiele mit `BotProfile`: leicht = Neuling, schwer = Profi (die
 * Spanne der Fairness-Messung, EXP-005). Auch „schwer“ hat Reaktionszeit, Zielrauschen und
 * Aussetzer. In EXP-045 (CHAOS-183) gegen die Mensch-Näherung bestätigt.
 */
export const BOT_STRENGTH_CORNERS = {
  leicht: BOT_PROFILES.neuling,
  schwer: BOT_PROFILES.profi,
} as const satisfies Record<'leicht' | 'schwer', BotProfile>;

/**
 * So stark verschiebt das Risiko eines Spielstils (CHAOS-186) ein Profil: Reaktionszeit
 * × (1 − `RISK_REACTION` · Risiko), Fehlstarts × (1 + `RISK_FALSE_START` · Risiko). Riskant heißt
 * schneller, aber öfter zu früh; vorsichtig heißt langsamer und seltener zu früh. Das ist ein
 * Tausch, keine Stärke (gemessen in EXP-044).
 */
export const RISK_REACTION = 0.12;
export const RISK_FALSE_START = 0.6;

/**
 * Bot-Profil zur Stärke `s` (0 = leicht … 1 = schwer), jeder Wert linear interpoliert; mit
 * Spielstil (`style`, CHAOS-186) danach um Risiko und Unfug verschoben.
 */
export function profileForStrength(
  strength: number,
  style: MinigameBotStyle = NEUTRAL_BOT_STYLE,
): BotProfile {
  const { leicht, schwer } = BOT_STRENGTH_CORNERS;
  const mix = (key: Exclude<keyof BotProfile, 'name' | 'mischief'>) =>
    lerpStrength(leicht[key], schwer[key], strength);
  return {
    name: `KI ${Math.round(lerpStrength(0, 100, strength))} %`,
    reactionMs: mix('reactionMs') * (1 - RISK_REACTION * style.risk),
    aimNoise: mix('aimNoise'),
    timingSdMs: mix('timingSdMs'),
    falseStart: Math.min(1, mix('falseStart') * (1 + RISK_FALSE_START * style.risk)),
    awareness: mix('awareness'),
    judgement: mix('judgement'),
    lapse: mix('lapse'),
    mischief: style.mischief,
  };
}

/**
 * Bot über die gemeinsame Schnittstelle (`MinigameBot`, `act` → `BotAction`) als Laufzeit-Bot
 * (`MinigameBotDriver`): Stick wird `move`, Knöpfe werden `press`/`release`. `observe` liefert
 * den Spielzustand zum Lesen (`null` = noch nicht bereit).
 */
export function kitBotDriver<G>(bot: MinigameBot<G>, observe: () => G | null): MinigameBotDriver {
  return {
    slot: bot.slot,
    tick: () => {
      const game = observe();
      if (game === null) return [];
      const action = bot.act(game);
      return action ? actionInputs(action) : [];
    },
  };
}

/** Reine Spiellogik mit dem Konstruktor der Pilot-Spiele: Slots, Zufall, Spielzeit in ms. */
export type KitLogicClass<G> = new (
  slots: readonly Slot[],
  rng: MinigameRng,
  timeLimitMs: number,
) => G;

/** Bot-Klasse mit dem Konstruktor der Baukasten-Bots: Slot, Profil, Zufall. */
export type KitBotClass<G> = new (
  slot: Slot,
  profile: BotProfile,
  rng: MinigameRng,
) => MinigameBot<G>;

/** Was `kitBotAdapter` von der Logik liest: Uhr, Ende und fester Schritt. */
export interface SteppedLogic {
  readonly clock: { readonly time: number };
  readonly finished: boolean;
  /** Punktestand; ohne ihn braucht `kitBotAdapter` ein eigenes `scores`. */
  readonly board?: { entries(): readonly { readonly score: number }[] };
  step(dt: number): unknown;
}

/**
 * `BotMatchAdapter` für eine Logik mit Uhr, `finished` und `step` (CHAOS-240): `create`, `bot`,
 * `step`, `finished` und `elapsedMs` kommen aus Klasse und Logik. Das Spiel gibt nur an, wie
 * eine Aktion wirkt (`apply`); die Punkte kommen aus `board`. Alles darf es ersetzen.
 */
export function kitBotAdapter<G extends SteppedLogic>(
  Logic: KitLogicClass<G>,
  Bot: KitBotClass<G>,
  game: Pick<BotMatchAdapter<G>, 'apply'> & Partial<BotMatchAdapter<G>>,
): BotMatchAdapter<G> {
  return {
    create: (slots, rng, durationMs) => new Logic(slots, rng, durationMs),
    bot: (slot, profile, rng) => new Bot(slot, profile, rng),
    step: (logic, dt) => void logic.step(dt),
    finished: (logic) => logic.finished,
    elapsedMs: (logic) => logic.clock.time * 1000,
    scores: (logic) => {
      if (!logic.board) throw new Error('kitBotAdapter: Logik ohne `board` braucht `scores`');
      return logic.board.entries().map((entry) => entry.score);
    },
    ...game,
  };
}

/**
 * Laufzeit-Bot für einen KI-Platz (`Minigame.createBot`): `Bot` mit dem Profil zur Stärke und
 * dem Zufall der Laufzeit, über `kitBotDriver` an `observe` gehängt.
 */
export function kitRuntimeBot<G>(
  Bot: KitBotClass<G>,
  options: MinigameBotOptions,
  observe: () => G | null,
): MinigameBotDriver {
  const bot = new Bot(
    options.slot,
    profileForStrength(options.strength, options.style),
    options.rng,
  );
  return kitBotDriver(bot, observe);
}

/** `BotAction` → Eingaben (Stick zuerst, dann drücken und halten, dann loslassen). */
export function actionInputs(action: BotAction): MinigameInput[] {
  const inputs: MinigameInput[] = [];
  if (action.stick) inputs.push({ type: 'move', x: action.stick.x, y: action.stick.y });
  for (const button of action.press ?? []) inputs.push({ type: 'press', button });
  for (const button of action.hold ?? []) inputs.push({ type: 'press', button });
  // Ein Druck ohne eigenes Loslassen ist ein kurzer Tipp (wie die Bots der Bot-Partien).
  for (const button of action.press ?? []) {
    if (!action.release?.includes(button)) inputs.push({ type: 'release', button });
  }
  for (const button of action.release ?? []) inputs.push({ type: 'release', button });
  return inputs;
}

/** Abweichende Strategie für den Eindringling-Test: baut aus dem normalen Bot einen Störer. */
export interface KitIntruder<G> {
  readonly id: string;
  readonly label: string;
  bot(slot: Slot, rng: MinigameRng, normal: MinigameBot<G>): MinigameBot<G>;
}

/** Eindringling, der statt des normalen Bots `act` spielt (oder dessen Zug abwandelt). */
export function kitIntruder<G>(
  id: string,
  label: string,
  act: (game: G, slot: Slot, normal: MinigameBot<G>) => BotAction | null,
): KitIntruder<G> {
  return {
    id,
    label,
    bot: (slot, _rng, normal) => ({
      slot,
      profile: normal.profile,
      act: (game) => act(game, slot, normal),
    }),
  };
}

/**
 * Dauerdrücken (Pflicht-Eindringling, `FairnessHarness.intruders[0]`): spielt wie der normale
 * Bot und drückt zusätzlich in jedem Schritt die genannten Knöpfe.
 */
export function dauerDruecker<G>(
  buttons: readonly ('a' | 'b')[] = ['a'],
  label = 'Dauerdrücken',
): KitIntruder<G> {
  return kitIntruder('dauer', label, (game, _slot, normal) => {
    const action = normal.act(game);
    return { ...action, press: [...new Set([...(action?.press ?? []), ...buttons])] };
  });
}

// --- Figuren-Bots für Physik-Spiele (EXP-006, Pudding-Gerangel, Krümel-Kehraus) -------------

/** Können eines Figuren-Bots in Havok-Spielen (EXP-006). */
export interface PawnBotSkill {
  readonly name: string;
  /** Alle wie viele Schritte neu entscheiden (Reaktionszeit). */
  readonly replanSteps: number;
  /** Zielfehler (Bogenmaß-Streuung der Stick-Richtung). */
  readonly noise: number;
  /** Wahrscheinlichkeit, einen guten Rempler auch zu nutzen. */
  readonly dashChance: number;
  /** Achtet auf Gefahren aus der Umgebung. */
  readonly aware: boolean;
}

/**
 * Stufen der Figuren-Bots: Neuling und Normal aus EXP-006 (`SKILLS.weak`/`normal`), Profi aus
 * der Fairness-Prüfung (CHAOS-84: plant alle 6 Schritte, zielt genauer, rempelt gezielter).
 */
export const PAWN_BOT_SKILLS = {
  profi: { name: 'profi', replanSteps: 6, noise: 0.12, dashChance: 0.8, aware: true },
  normal: { name: 'normal', replanSteps: 10, noise: 0.25, dashChance: 0.6, aware: true },
  neuling: { name: 'schwach', replanSteps: 24, noise: 0.6, dashChance: 0.3, aware: false },
} as const satisfies Record<string, PawnBotSkill>;

/** Ab dieser Stärke achtet ein Figuren-Bot auf Gefahren (Neuling nicht, Normal schon). */
export const PAWN_AWARE_FROM = 0.3;

/** Zuschlag auf die Rempel-Neigung je Risiko bzw. Unfug eines Spielstils (CHAOS-186). */
export const STYLE_DASH_RISK = 0.2;
export const STYLE_DASH_MISCHIEF = 0.2;

/**
 * Figuren-Können zur Stärke `s` (leicht = Neuling, schwer = Profi); ein Spielstil (`style`,
 * CHAOS-186) verschiebt nur die Rempel-Neigung (riskant und hinterlistig rempeln öfter).
 */
export function pawnSkillForStrength(
  strength: number,
  style: MinigameBotStyle = NEUTRAL_BOT_STYLE,
): PawnBotSkill {
  const { neuling, profi } = PAWN_BOT_SKILLS;
  const dash =
    lerpStrength(neuling.dashChance, profi.dashChance, strength) +
    STYLE_DASH_RISK * style.risk +
    STYLE_DASH_MISCHIEF * style.mischief;
  return {
    name: `KI ${Math.round(lerpStrength(0, 100, strength))} %`,
    replanSteps: Math.round(lerpStrength(neuling.replanSteps, profi.replanSteps, strength)),
    noise: lerpStrength(neuling.noise, profi.noise, strength),
    dashChance: Math.max(0, Math.min(1, dash)),
    aware: lerpStrength(0, 1, strength) >= PAWN_AWARE_FROM,
  };
}

/** Entscheid eines Figuren-Bots: Stick (x, y = +z) und ob gerempelt wird (A). */
export interface PawnDecision {
  readonly x: number;
  readonly y: number;
  readonly dash: boolean;
}

/** Was ein Figuren-Bot von einer Figur sieht (`HavokPawn.view`, CHAOS-241). */
export interface PawnBotView {
  readonly slot: Slot;
  readonly x: number;
  readonly z: number;
  /** Rutschen (waagrechte Geschwindigkeit). */
  readonly vx: number;
  readonly vz: number;
  /** Gefallen bzw. geparkt. */
  readonly out: boolean;
  readonly canDash: boolean;
}

/** Richtung (dx, dz) → Stick mit gleichverteiltem Zielfehler ±`noise` und Tempo `speed`. */
export function aim(
  dx: number,
  dz: number,
  noise: number,
  rng: MinigameRng,
  speed = 1,
): PawnDecision {
  const len = Math.hypot(dx, dz);
  if (len < 1e-3) return { x: 0, y: 0, dash: false };
  const angle = Math.atan2(dz, dx) + (rng.next() * 2 - 1) * noise;
  const s = Math.min(1, speed);
  return { x: Math.cos(angle) * s, y: Math.sin(angle) * s, dash: false };
}

/**
 * Laufzeit-Bot für Figuren-Spiele: entscheidet alle `skill.replanSteps` Schritte neu (versetzt
 * je Platz wie in EXP-006), lenkt dorthin und rempelt mit A. `decide` liefert `null`, solange
 * es nichts zu entscheiden gibt (Figur raus, Spiel noch nicht bereit).
 */
export function pawnBotDriver(
  slot: Slot,
  skill: PawnBotSkill,
  decide: () => PawnDecision | null,
): MinigameBotDriver {
  let step = 0;
  let planned = false;
  return {
    slot,
    tick: () => {
      const due = (step + slot * 3) % skill.replanSteps === 0 || !planned;
      step++;
      if (!due) return [];
      const decision = decide();
      if (!decision) return [];
      planned = true;
      const inputs: MinigameInput[] = [{ type: 'move', x: decision.x, y: decision.y }];
      if (decision.dash) {
        inputs.push({ type: 'press', button: 'a' }, { type: 'release', button: 'a' });
      }
      return inputs;
    },
  };
}
