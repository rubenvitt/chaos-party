/**
 * Bot-Simulation ganzer Partien für Balance-Experimente (CHAOS-24, M4: CHAOS-40): Brett-Tempo,
 * Münzbelohnungen, Item-Häufigkeit, Reaktionsdauer, Partiedauer mit echten Minispielen.
 * Deterministisch je Seed.
 *
 * Die Simulation ersetzt keinen menschlichen Spaßtest; sie liefert objektive Kennzahlen
 * (Dauer, Abstände, Sabotage-Häufigkeit) für den Vergleich von Regelvarianten.
 */
import { KOOP_MAX_TIER, rankByScore, teamPlacements } from '@chaos-party/minigame-sdk';
import { avalancheAt, isCableEdge, isIce } from '../board/hazards.ts';
import { decideBoardPrompt, type BoardDecisionPolicy } from '../ai/board.ts';
import { mashTimes } from '../ai/duel.ts';
import { sampleDelay, sampleRange, type DelayModel, type MsRange } from '../ai/timing.ts';
import { createRng } from '../rng.ts';
import type {
  BoardDefinition,
  BoardEventKind,
  GameEvent,
  GameState,
  ItemKind,
  LotPrize,
  MinigameOutcome,
  MinigameSpec,
  PlayerState,
  Prompt,
  RankingEntry,
  RuleSet,
  Slot,
  StepResult,
} from '../types.ts';
import { DEFAULT_RULES } from './defaults.ts';
import { rankPlayers } from './economy.ts';
import { ITEM_KINDS } from './items.ts';
import { createGame, step } from './machine.ts';
import { PLACEHOLDER_MINIGAME } from './minigame.ts';
import { BOARD_EVENT_KINDS } from './spaces.ts';

export type { DelayModel, LogNormalMs, MsRange } from '../ai/timing.ts';
export { sampleDelay };
export { TRAP_LOOKAHEAD } from '../ai/board.ts';

/**
 * Bots der Balance-Simulation: Brett-Entscheidungen wie die Live-KI ({@link BoardDecisionPolicy},
 * `ai/board.ts`, CHAOS-181) plus feste Zeiten und Minispiel-Ergebnisse ohne echte Minispiele.
 */
export interface BotPolicy extends BoardDecisionPolicy {
  /** Wahrscheinlichkeit, im Reaktionsfenster überhaupt zu reagieren. */
  readonly reactionChance: number;
  /** Reaktionszeit; liegt sie hinter der Frist, ist die Reaktion zu spät (`stale-prompt`). */
  readonly reactionDelayMs: DelayModel;
  /** Entscheidungszeit für alle anderen Prompts (Würfeln, Weg, Trophäe, Ziel). */
  readonly decisionMs: MsRange;
  /** Feste Wegwahl je Slot (siehe `BoardDecisionPolicy.routes`); hier immer gesetzt. */
  readonly routes: Readonly<Partial<Record<Slot, 'short' | 'long'>>>;
  /**
   * Echte Minispiele (M3/M4): So lange nach Ende der Spielzeit meldet der „Host“ das Ergebnis
   * (Abschlussbild, Netz). Nur mit `SimulationOptions.minigames`.
   */
  readonly minigameResultDelayMs: number;
  /**
   * Punkte je Spieler und Minispiel: gleichverteilt 0 … `minigameScoreSpread` plus Können
   * (`minigameSkill`). Kleine Spannweite = mehr Gleichstände.
   */
  readonly minigameScoreSpread: number;
  /** Zusatzpunkte je Slot im Minispiel (Können; fehlt = 0). */
  readonly minigameSkill: Readonly<Partial<Record<Slot, number>>>;
  /**
   * Teams (CHAOS-89): So oft gewinnt die Einzelperson bei 1 gegen 3 bzw. 1 gegen 2. Fehlt =
   * 0,45 (das Spiel gleicht die Teamgröße aus, die Einzelperson trägt allein mehr Druck).
   */
  readonly soloWinChance?: number;
  /** Drücker je Sekunde im Münzklau-Duell (CHAOS-262), je Slot; fehlt = 6. */
  readonly mashRates?: Readonly<Partial<Record<Slot, number>>>;
}

export const DEFAULT_BOT_POLICY: BotPolicy = {
  itemUseChance: 0.5,
  buyTrophies: true,
  target: 'richest',
  reactionChance: 0.7,
  reactionDelayMs: [600, 3600],
  decisionMs: [800, 2500],
  trophyPathChance: 0,
  avoidTrapChance: 0,
  routes: {},
  minigameResultDelayMs: 500,
  // Gleichstand auf Platz 1 bei 4 Spielern ≈ 4 %, wie die echten Minispiele (EXP-005 … 007).
  minigameScoreSpread: 40,
  minigameSkill: {},
};

export interface SimulationOptions {
  readonly board: BoardDefinition;
  readonly rules?: RuleSet;
  readonly rounds: number;
  readonly seed: number;
  readonly players: 2 | 3 | 4;
  readonly policy?: Partial<BotPolicy>;
  /**
   * Echte Minispiele (Katalog-Rotation): game-core zieht je Runde eines, die Bots liefern ein
   * Ergebnis nach Spielzeit + `minigameResultDelayMs`. Fehlt/leer = M2-Platzhalter.
   */
  readonly minigames?: readonly MinigameSpec[];
  /** Schnellfeuer-Minispiel (CHAOS-90); kommt nur mit `rules.rapidFire`. */
  readonly rapidFire?: MinigameSpec;
  /**
   * Live-KI-Plätze (CHAOS-186): Liefert der Haken für einen Prompt eine Antwort, gilt sie statt
   * der `policy` (Option `null` = nicht antworten, die Frist entscheidet). `undefined` = wie
   * bisher. Der Haken zieht aus eigenen Strömen; der Bot-Strom der Simulation bleibt unberührt.
   */
  readonly seatAnswer?: (
    prompt: Prompt,
    state: GameState,
  ) => { readonly option: string | null; readonly delayMs: number } | undefined;
  /**
   * Punkte je Platz in einem echten Minispiel (CHAOS-183: Können je Platz und Spiel). Fehlt der
   * Haken, würfelt die `policy` (`minigameScoreSpread`, `minigameSkill`). Der Haken zieht aus
   * eigenen Strömen; der Bot-Strom der Simulation bleibt dann unberührt.
   */
  readonly minigameScores?: (minigameId: string) => ReadonlyMap<Slot, number>;
  /** Jedes Regel-Ereignis mit Zeitpunkt und Stand danach, z. B. für Kennzahlen je Platz. */
  readonly onEvent?: (event: GameEvent, at: number, state: GameState) => void;
}

/** Ein gewertetes Minispiel der Partie (Reihenfolge wie gespielt). */
export interface SimulationMinigame {
  readonly round: number;
  readonly id: string;
  /** Slots auf Platz 1 (Gleichstand: mehrere). */
  readonly winners: readonly Slot[];
}

export interface SimulationPlayerResult {
  readonly slot: Slot;
  readonly place: number;
  readonly coins: number;
  readonly trophies: number;
  /** Summe aller Münzgewinne der Partie (`PlayerStats.coinsEarned`). */
  readonly coinsEarned: number;
}

/** Ein entschiedenes Münzklau-Duell (CHAOS-262). */
export type SimulationDuel = Omit<Extract<GameEvent, { type: 'duel-resolved' }>, 'type'>;

/** Ein Münzverlust durch Sabotage (Klau nach Reaktion oder ausgelöste Falle). */
export interface SabotageLoss {
  readonly kind: 'steal' | 'trap';
  /** Geschädigter Spieler. */
  readonly slot: Slot;
  /** Tatsächlich verlorene Münzen (0 z. B. bei leerem Beutel). */
  readonly amount: number;
  /** Bestand unmittelbar vor dem Verlust. */
  readonly before: number;
  /** Runde, in der der Verlust geschah (1 … `rounds`). */
  readonly round: number;
}

export interface SimulationResult {
  readonly seed: number;
  readonly players: number;
  readonly rounds: number;
  /** Geschätzte Partiedauer: Pacing-Zeiten + Bot-Entscheidungszeiten (ms). */
  readonly durationMs: number;
  readonly turns: number;
  /** Dauer je Zug von `turn-started` bis `turn-ended` (ms). */
  readonly turnDurationsMs: readonly number[];
  readonly avgTurnMs: number;
  /** Gewürfelte Bewegung je Zug (ohne Windstoß/Tausch). */
  readonly spacesPerTurn: readonly number[];
  readonly avgSpacesPerTurn: number;
  readonly standings: readonly SimulationPlayerResult[];
  readonly ranking: readonly RankingEntry[];
  /**
   * Zwischenstand nach Runde `floor(rounds / 2)` (gleiche Wertung wie der Endstand), `null`
   * bei weniger als 2 Runden. Für den Aufholeffekt: Wie oft gewinnt, wer zur Hälfte führt?
   */
  readonly midRanking: readonly RankingEntry[] | null;
  /** Gespielte Minispiele (ohne Platzhalter: echte mit Ergebnis). */
  readonly minigamesPlayed: number;
  /** Gewertete echte Minispiele mit Runde und Siegern (CHAOS-90: Schnellfeuer-Auswertung). */
  readonly minigameLog: readonly SimulationMinigame[];
  /** Spielerzustand am Ende (Statistik, Minispiel-Siege) für nachgelagerte Wertungsvarianten. */
  readonly finalPlayers: readonly PlayerState[];
  /** Minispiele mit geteiltem 1. Platz. */
  readonly minigameSharedWins: number;
  /** Münzen aus Minispielen (Grund `minigame`, alle Spieler zusammen; CHAOS-89). */
  readonly minigameCoins: number;
  /** Minispiele mit Teams bzw. Koop (CHAOS-89). */
  readonly teamMinigames: number;
  /** Trophäen Platz 1 minus Platz 2 (`null` bei einem Spieler). */
  readonly trophyGap: number | null;
  readonly trophiesBought: number;
  /** Gekaufte Trophäen je Feld (CHAOS-199: Sind alle Trophäen-Kandidaten erreichbar?). */
  readonly trophySpacesBought: Readonly<Record<string, number>>;
  /** Gewählte Wege je Ziel-Feld an Gabeln (`path-chosen`, auch automatisch gewählte). */
  readonly pathsChosen: Readonly<Record<string, number>>;
  /** Jede Wegwahl in Reihenfolge, mit Spieler (Wegwahl gegen Platzierung, CHAOS-199). */
  readonly pathChoices: readonly { readonly slot: Slot; readonly spaceId: string }[];
  /** Durchfahrten drehender Felder je Ausgang (Karussell, CHAOS-199). */
  readonly rotationExits: Readonly<Record<string, number>>;
  /** Rutschpartien auf Eis (CHAOS-198) und dabei gerutschte Felder. */
  readonly iceSlides: number;
  readonly iceSlideSpaces: number;
  /** Seilbahnfahrten (CHAOS-198). */
  readonly cableRides: number;
  /** Abgegangene Lawinen und getroffene Figuren (CHAOS-198). */
  readonly avalanches: number;
  readonly avalancheHits: number;
  /** Gezogene Lose je Ausgang (Losbude, CHAOS-217). */
  readonly lotsDrawn: Readonly<Record<LotPrize, number>>;
  readonly coinSteals: number;
  readonly coinsStolen: number;
  readonly trapsPlaced: number;
  readonly trapsTriggered: number;
  /** Fallen, die ein Schild abgefangen hat (`shieldBlocksTrap`); zählen nicht als ausgelöst. */
  readonly trapsBlocked: number;
  readonly coinsLostToTraps: number;
  readonly reactions: Readonly<Record<'shield' | 'brace' | 'timeout', number>>;
  /** Reaktionen, die nach der Frist kamen (`stale-prompt`). */
  readonly lateReactions: number;
  /** Münzklau-Duelle (CHAOS-262) in Reihenfolge; ohne die Regel leer. */
  readonly duels: readonly SimulationDuel[];
  /** Je Reaktionsfenster: Zeit von der Öffnung bis zur Auflösung (ms, ohne Ergebnisanzeige). */
  readonly reactionWaitsMs: readonly number[];
  /** Münzverluste durch Sabotage, in Reihenfolge (Schild-Abwehr erzeugt keinen Eintrag). */
  readonly sabotageLosses: readonly SabotageLoss[];
  readonly itemsGained: Readonly<Record<ItemKind, number>>;
  readonly itemsUsed: Readonly<Record<ItemKind, number>>;
  readonly boardEvents: Readonly<Record<BoardEventKind, number>>;
  readonly autoChoices: number;
  readonly events: number;
}

const MAX_COMMANDS = 1_000_000;
const SIM_NAMES = ['Rot', 'Blau', 'Grün', 'Gelb'] as const;

function counter<K extends string>(keys: readonly K[]): Record<K, number> {
  const result = {} as Record<K, number>;
  for (const key of keys) result[key] = 0;
  return result;
}

/** Eine Partie mit Bots zu Ende spielen und Kennzahlen sammeln. */
export function simulateGame(options: SimulationOptions): SimulationResult {
  const policy: BotPolicy = { ...DEFAULT_BOT_POLICY, ...options.policy };
  const rules = options.rules ?? DEFAULT_RULES;
  const slots = ([1, 2, 3, 4] as const).slice(0, options.players);
  let state = createGame({
    board: options.board,
    rules,
    rounds: options.rounds,
    seed: options.seed,
    players: slots.map((slot) => ({ slot, name: SIM_NAMES[slot - 1] ?? `Bot ${String(slot)}` })),
    ...(options.minigames ? { minigames: options.minigames } : {}),
    ...(options.rapidFire ? { rapidFire: options.rapidFire } : {}),
  });
  // Eigener Zufall für Bot-Entscheidungen, damit der Spiel-RNG nur Regeln bedient.
  const bot = createRng((options.seed ^ 0x5bd1e995) >>> 0);

  const turnDurations: number[] = [];
  const spacesPerTurn: number[] = [];
  const reactions = { shield: 0, brace: 0, timeout: 0 };
  const itemsGained = counter(ITEM_KINDS);
  const itemsUsed = counter(ITEM_KINDS);
  // „Schnellfeuer!“ (CHAOS-90) zählt erst, wenn es vorkommt; sonst bleiben die Zähler wie vorher.
  const boardEvents = counter<BoardEventKind>(BOARD_EVENT_KINDS);
  let turnStart = 0;
  let turnSpaces = 0;
  let round = 0;
  let countingMoves = false;
  let trophiesBought = 0;
  const trophySpacesBought: Record<string, number> = {};
  const pathsChosen: Record<string, number> = {};
  const pathChoices: { slot: Slot; spaceId: string }[] = [];
  const rotationExits: Record<string, number> = {};
  const rotating = new Map((options.board.rotations ?? []).map((r) => [r.space, r.exits]));
  const positions = new Map<Slot, string>(slots.map((slot) => [slot, options.board.start]));
  let iceSlides = 0;
  let iceSlideSpaces = 0;
  let cableRides = 0;
  let avalanches = 0;
  let avalancheHits = 0;
  /** Zwischen `round-started` mit Lawine und dem ersten Zug: Verluste sind Lawinentreffer. */
  let inAvalanche = false;
  /** Letztes Ereignis war ein `moved` dieses Slots (Rutschpartie folgt direkt dem Laufen). */
  let lastMoved: Slot | null = null;
  const bump = (record: Record<string, number>, key: string): void => {
    record[key] = (record[key] ?? 0) + 1;
  };
  const lotsDrawn: Record<LotPrize, number> = { coins: 0, jackpot: 0, item: 0, blank: 0 };
  let coinSteals = 0;
  let coinsStolen = 0;
  let minigameCoins = 0;
  let teamMinigames = 0;
  let trapsPlaced = 0;
  let trapsTriggered = 0;
  let trapsBlocked = 0;
  /** Letztes Ereignis war eine Falle ohne Verlust: ein folgender Schild hat sie abgefangen. */
  let trapWithoutLoss = false;
  let coinsLostToTraps = 0;
  let lateReactions = 0;
  const reactionWaits: number[] = [];
  const duels: SimulationDuel[] = [];
  let reactionOpenedAt = 0;
  const sabotageLosses: SabotageLoss[] = [];
  const coins = new Map<Slot, number>(slots.map((slot) => [slot, rules.economy.startCoins]));
  let autoChoices = 0;
  let eventCount = 0;

  const record = (event: GameEvent, at: number): void => {
    eventCount += 1;
    options.onEvent?.(event, at, state);
    const blockedTrap = trapWithoutLoss && event.type === 'item-used' && event.item === 'shield';
    trapWithoutLoss = event.type === 'trap-triggered' && event.amount === 0;
    if (blockedTrap) {
      // CHAOS-51: Schild gegen Falle – keine Sabotage, kein Verlust-Eintrag.
      trapsTriggered -= 1;
      trapsBlocked += 1;
      sabotageLosses.pop();
    }
    const afterMove = lastMoved;
    lastMoved = event.type === 'moved' ? event.slot : null;
    switch (event.type) {
      case 'round-started':
        inAvalanche = avalancheAt(options.board, event.round) !== undefined;
        if (inAvalanche) avalanches += 1;
        break;
      case 'turn-started':
        inAvalanche = false;
        round = event.round;
        turnStart = at;
        turnSpaces = 0;
        countingMoves = false;
        break;
      case 'dice-rolled':
        countingMoves = true;
        break;
      case 'moved': {
        if (countingMoves) turnSpaces += event.path.length;
        let from = positions.get(event.slot);
        if (afterMove === event.slot && from !== undefined && isIce(options.board, from)) {
          iceSlides += 1;
          iceSlideSpaces += event.path.length;
        }
        for (const to of event.path) {
          // Nur echte Ausfahrten, kein Platztausch vom Karussell weg.
          if (from !== undefined && rotating.get(from)?.includes(to)) bump(rotationExits, to);
          from = to;
        }
        if (from !== undefined) positions.set(event.slot, from);
        break;
      }
      case 'path-chosen': {
        const at = positions.get(event.slot);
        if (at !== undefined && isCableEdge(options.board, at, event.spaceId)) cableRides += 1;
        bump(pathsChosen, event.spaceId);
        pathChoices.push({ slot: event.slot, spaceId: event.spaceId });
        break;
      }
      case 'board-event':
        countingMoves = false;
        if (!(event.event in boardEvents)) boardEvents[event.event] = 0;
        boardEvents[event.event] += 1;
        break;
      case 'turn-ended':
        turnDurations.push(at - turnStart);
        spacesPerTurn.push(turnSpaces);
        countingMoves = false;
        break;
      case 'trophy-bought':
        trophiesBought += 1;
        bump(trophySpacesBought, event.spaceId);
        break;
      case 'lot-drawn':
        lotsDrawn[event.prize] += 1;
        break;
      case 'item-gained':
        itemsGained[event.item] += 1;
        break;
      case 'item-used':
        itemsUsed[event.item] += 1;
        if (event.item === 'coin-steal') coinSteals += 1;
        break;
      case 'coins-changed':
        if (inAvalanche && event.delta < 0) avalancheHits += 1;
        coins.set(event.slot, event.balance);
        if (event.reason === 'minigame') minigameCoins += event.delta;
        break;
      case 'coins-stolen':
        coinsStolen += event.amount;
        // Der Transfer ist schon verbucht: Bestand davor = jetzt + Verlust.
        sabotageLosses.push({
          kind: 'steal',
          slot: event.from,
          amount: event.amount,
          before: (coins.get(event.from) ?? 0) + event.amount,
          round,
        });
        break;
      case 'trap-placed':
        trapsPlaced += 1;
        break;
      case 'trap-triggered':
        trapsTriggered += 1;
        coinsLostToTraps += event.amount;
        // Das Ereignis kommt vor dem Transfer: Bestand ist noch der alte.
        sabotageLosses.push({
          kind: 'trap',
          slot: event.slot,
          amount: event.amount,
          before: coins.get(event.slot) ?? 0,
          round,
        });
        break;
      case 'duel-resolved': {
        const { attacker, target, stake, presses, by, amount } = event;
        duels.push({ attacker, target, stake, presses, by, amount });
        break;
      }
      case 'reaction-opened':
        reactionOpenedAt = at;
        break;
      case 'reaction-resolved':
        reactions[event.result] += 1;
        reactionWaits.push(at - reactionOpenedAt);
        break;
      case 'player-auto':
        autoChoices += 1;
        break;
      default:
        break;
    }
  };

  const midRound = Math.floor(options.rounds / 2);
  let midRanking = null as RankingEntry[] | null;
  let minigamesPlayed = 0;
  let minigameSharedWins = 0;
  const minigameLog: SimulationMinigame[] = [];

  const apply = (result: StepResult, at: number): void => {
    if (!result.ok) {
      throw new Error(
        `Simulation: unerwarteter Fehler ${result.error.code}: ${result.error.message}`,
      );
    }
    state = result.state;
    for (const event of result.events) {
      record(event, at);
      if (event.type === 'round-ended' && event.round === midRound && midRound >= 1) {
        midRanking = rankPlayers(state.players);
      }
      if (event.type === 'minigame-results' && !event.aborted) {
        minigamesPlayed += 1;
        if (state.minigame && state.minigame.id !== PLACEHOLDER_MINIGAME) {
          minigameLog.push({
            round: state.minigame.round,
            id: state.minigame.id,
            winners: event.placements.filter((p) => p.place === 1).map((p) => p.slot),
          });
        }
        if (event.placements.filter((p) => p.place === 1).length > 1) minigameSharedWins += 1;
      }
    }
  };

  /**
   * Ergebnis eines echten Minispiels: Punkte je Slot, Plätze wie im SDK („1224“). Bei Teams
   * (CHAOS-89) gewinnt die Einzelperson mit `soloWinChance`, sonst das Team mit mehr Punkten im
   * Schnitt; Koop-Stufe = mittlere Punkte relativ zur Spannweite. Ohne Teams bleibt der
   * Zufallsverbrauch wie vorher.
   */
  const minigameResult = (minigame: NonNullable<GameState['minigame']>, at: number): void => {
    const spec = [
      ...(options.minigames ?? []),
      ...(options.rapidFire ? [options.rapidFire] : []),
    ].find((m) => m.id === minigame.id);
    const spread = Math.max(0, Math.round(policy.minigameScoreSpread));
    const given = options.minigameScores?.(minigame.id);
    const scores = state.players.map((p) => {
      if (given) return { slot: p.slot, score: given.get(p.slot) ?? 0 };
      const base = bot.int(0, spread);
      const skill = policy.minigameSkill[p.slot] ?? 0;
      return { slot: p.slot, score: spec?.scoring === 'lower' ? base - skill : base + skill };
    });
    const scoring = spec?.scoring ?? 'higher';
    const teams = minigame.teams;
    let placements = rankByScore(scores, scoring);
    let outcome: MinigameOutcome | undefined;
    if (teams) {
      teamMinigames += 1;
      if (teams.layout === 'koop') {
        const average = scores.reduce((sum, e) => sum + e.score, 0) / Math.max(1, scores.length);
        const tier = Math.round((average / Math.max(1, spread)) * KOOP_MAX_TIER);
        outcome = { kind: 'koop', tier: Math.max(0, Math.min(KOOP_MAX_TIER, tier)) };
      } else {
        const soloLayout = (teams.teams[0]?.length ?? 0) === 1 && (teams.teams[1]?.length ?? 0) > 1;
        let winner: number | null;
        if (soloLayout) {
          winner = bot.next() < (policy.soloWinChance ?? 0.45) ? 0 : 1;
        } else {
          const sign = scoring === 'higher' ? 1 : -1;
          const meanOf = (team: readonly Slot[]) =>
            team.reduce((sum, slot) => sum + (scores.find((e) => e.slot === slot)?.score ?? 0), 0) /
            team.length;
          const [a = 0, b = 0] = teams.teams.map(meanOf);
          winner = a === b ? null : sign * (a - b) > 0 ? 0 : 1;
        }
        placements = teamPlacements(teams, winner, scores, scoring);
        outcome = { kind: 'teams', winner };
      }
    }
    apply(
      step(state, {
        type: 'minigame-result',
        minigameId: minigame.id,
        round: minigame.round,
        placements,
        ...(outcome ? { outcome } : {}),
        at,
      }),
      at,
    );
  };

  /** Münzklau-Duell (CHAOS-262): Schild wie im Reaktionsfenster, sonst drücken beide. */
  const playDuel = (duel: NonNullable<GameState['duel']>): void => {
    const target = state.players.find((p) => p.slot === duel.target);
    if (target?.items.includes('shield') && bot.next() < policy.reactionChance) {
      const at = state.now + sampleDelay(bot, policy.reactionDelayMs);
      if (at < duel.endsAt) {
        apply(step(state, { type: 'duel', slot: duel.target, action: 'shield', at }), at);
        return;
      }
    }
    const playMs = duel.endsAt - duel.startsAt;
    const presses = [duel.attacker, duel.target]
      .flatMap((slot) =>
        mashTimes(bot, policy.mashRates?.[slot] ?? 6, playMs).map((t) => ({ slot, t })),
      )
      .sort((a, b) => a.t - b.t);
    for (const { slot, t } of presses) {
      const at = Math.max(state.now, duel.startsAt + t);
      if (at < duel.endsAt) apply(step(state, { type: 'duel', slot, action: 'mash', at }), at);
    }
    apply(step(state, { type: 'tick', at: duel.endsAt }), duel.endsAt);
  };

  apply(step(state, { type: 'start', at: 0 }), 0);
  for (let i = 0; state.phase !== 'game-results'; i++) {
    if (i > MAX_COMMANDS) throw new Error('Simulation endet nicht');
    const prompt = state.prompt;
    const minigame = state.minigame;
    if (
      prompt === null &&
      state.phase === 'minigame-play' &&
      minigame !== null &&
      minigame.id !== PLACEHOLDER_MINIGAME &&
      minigame.placements === null &&
      minigame.playStartedAt !== null
    ) {
      const at = Math.max(
        state.now,
        minigame.playStartedAt + minigame.playMs + policy.minigameResultDelayMs,
      );
      minigameResult(minigame, at);
      continue;
    }
    // CHAOS-214: Bots lesen die Anleitung (Bedenkzeit) und drücken nacheinander „Bereit“.
    const waiting =
      state.phase === 'minigame-intro' && minigame?.ready !== undefined
        ? state.players.find((p) => p.connected && !minigame.ready?.includes(p.slot))
        : undefined;
    if (prompt === null && waiting) {
      const at = state.now + sampleRange(bot, policy.decisionMs);
      apply(step(state, { type: 'minigame-ready', slot: waiting.slot, at }), at);
      continue;
    }
    if (prompt === null && state.duel && state.duel.result === undefined) {
      playDuel(state.duel);
      continue;
    }
    if (prompt === null) {
      if (state.resumeAt === null) throw new Error(`Simulation hängt in Phase ${state.phase}`);
      apply(step(state, { type: 'tick', at: state.resumeAt }), state.resumeAt);
      continue;
    }
    const seat = options.seatAnswer?.(prompt, state);
    if (seat !== undefined) {
      if (seat.option === null) {
        const at = prompt.deadline ?? state.now;
        apply(step(state, { type: 'tick', at }), at);
        continue;
      }
      const at = state.now + Math.max(0, seat.delayMs);
      const result = step(state, {
        type: 'choose',
        slot: prompt.slot,
        promptId: prompt.id,
        option: seat.option,
        at,
      });
      if (!result.ok && result.error.code === 'stale-prompt') {
        if (prompt.kind === 'reaction') lateReactions += 1;
        const deadline = prompt.deadline ?? at;
        apply(step(state, { type: 'tick', at: deadline }), deadline);
        continue;
      }
      apply(result, at);
      continue;
    }
    if (prompt.kind === 'reaction' && !(bot.next() < policy.reactionChance)) {
      // Keine Reaktion: Fenster läuft ab.
      const at = prompt.deadline ?? state.now;
      apply(step(state, { type: 'tick', at }), at);
      continue;
    }
    const delay =
      prompt.kind === 'reaction'
        ? sampleDelay(bot, policy.reactionDelayMs)
        : sampleRange(bot, policy.decisionMs);
    const at = state.now + delay;
    const option = decideBoardPrompt(prompt, state, options.board, policy, bot);
    const result = step(state, {
      type: 'choose',
      slot: prompt.slot,
      promptId: prompt.id,
      option,
      at,
    });
    if (!result.ok && result.error.code === 'stale-prompt' && prompt.kind === 'reaction') {
      lateReactions += 1;
      // Das Fenster ist an der Frist zu Ende gegangen; ab dort läuft die Partie weiter.
      const deadline = prompt.deadline ?? at;
      apply(step(state, { type: 'tick', at: deadline }), deadline);
      continue;
    }
    apply(result, at);
  }

  const ranking = state.ranking ?? [];
  const first = ranking[0];
  const second = ranking[1];
  const mean = (values: readonly number[]): number =>
    values.length === 0 ? 0 : values.reduce((sum, v) => sum + v, 0) / values.length;

  return {
    seed: options.seed,
    players: options.players,
    rounds: options.rounds,
    durationMs: state.now,
    turns: turnDurations.length,
    turnDurationsMs: turnDurations,
    avgTurnMs: mean(turnDurations),
    spacesPerTurn,
    avgSpacesPerTurn: mean(spacesPerTurn),
    standings: ranking.map((r) => ({
      slot: r.slot,
      place: r.place,
      coins: r.coins,
      trophies: r.trophies,
      coinsEarned: state.players.find((p) => p.slot === r.slot)?.stats.coinsEarned ?? 0,
    })),
    ranking,
    midRanking,
    minigamesPlayed,
    minigameLog,
    finalPlayers: state.players,
    minigameSharedWins,
    minigameCoins,
    teamMinigames,
    trophyGap: first && second ? first.trophies - second.trophies : null,
    trophiesBought,
    trophySpacesBought,
    pathsChosen,
    pathChoices,
    rotationExits,
    iceSlides,
    iceSlideSpaces,
    cableRides,
    avalanches,
    avalancheHits,
    lotsDrawn,
    coinSteals,
    coinsStolen,
    trapsPlaced,
    trapsTriggered,
    trapsBlocked,
    coinsLostToTraps,
    reactions,
    lateReactions,
    duels,
    reactionWaitsMs: reactionWaits,
    sabotageLosses,
    itemsGained,
    itemsUsed,
    boardEvents,
    autoChoices,
    events: eventCount,
  };
}

export interface SimulationSummary {
  readonly games: number;
  readonly avgDurationMs: number;
  readonly avgTurnMs: number;
  readonly avgSpacesPerTurn: number;
  readonly avgTrophyGap: number;
  /** Anteil Partien, in denen Platz 1 geteilt ist. */
  readonly sharedWinRate: number;
  readonly avgTrophiesBought: number;
  readonly avgCoinSteals: number;
  readonly avgCoinsStolen: number;
  readonly avgTrapsTriggered: number;
  readonly reactionShares: Readonly<Record<'shield' | 'brace' | 'timeout', number>>;
  readonly avgFinalCoins: number;
}

/** Mittelwerte über mehrere Simulationen (z. B. Seeds 1–200 je Variante). */
export function summarizeSimulations(results: readonly SimulationResult[]): SimulationSummary {
  const n = results.length;
  const avg = (pick: (r: SimulationResult) => number): number =>
    n === 0 ? 0 : results.reduce((sum, r) => sum + pick(r), 0) / n;
  const totalReactions = results.reduce(
    (sum, r) => sum + r.reactions.shield + r.reactions.brace + r.reactions.timeout,
    0,
  );
  const share = (key: 'shield' | 'brace' | 'timeout'): number =>
    totalReactions === 0 ? 0 : results.reduce((s, r) => s + r.reactions[key], 0) / totalReactions;
  return {
    games: n,
    avgDurationMs: avg((r) => r.durationMs),
    avgTurnMs: avg((r) => r.avgTurnMs),
    avgSpacesPerTurn: avg((r) => r.avgSpacesPerTurn),
    avgTrophyGap: avg((r) => r.trophyGap ?? 0),
    sharedWinRate: avg((r) => (r.ranking.filter((e) => e.place === 1).length > 1 ? 1 : 0)),
    avgTrophiesBought: avg((r) => r.trophiesBought),
    avgCoinSteals: avg((r) => r.coinSteals),
    avgCoinsStolen: avg((r) => r.coinsStolen),
    avgTrapsTriggered: avg((r) => r.trapsTriggered),
    reactionShares: { shield: share('shield'), brace: share('brace'), timeout: share('timeout') },
    avgFinalCoins: avg((r) =>
      r.standings.length === 0
        ? 0
        : r.standings.reduce((s, p) => s + p.coins, 0) / r.standings.length,
    ),
  };
}
