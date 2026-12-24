/**
 * KI-Sitze in der Session (CHAOS-179, ADR-020 §3): Ein KI-Platz ist ein **virtueller
 * Controller** ohne Verbindung. Er liest denselben Kontext wie ein Controller (offener Prompt mit
 * Optionen, eigener Stand, Minispiel-Anleitung) und antwortet über denselben Weg wie `choose`
 * bzw. `ready`, mit denselben Prüfungen in Session und game-core. Ungültige oder verspätete
 * Antworten weist die Session ab wie bei Menschen.
 *
 * Was die KI wählt und wie lange sie überlegt, entscheidet eine {@link AiSeatPolicy}, die die
 * Session je Partie neu erzeugt ({@link AiPolicyFactory}). Standard ist die Brett-KI
 * ({@link createBoardAiPolicy}, CHAOS-181) aus `@chaos-party/game-core` (`ai/`): Stärke,
 * Denkpause, verpasste Reaktionen, eigene Zufallsströme je Platz. Persönlichkeiten (CHAOS-186)
 * setzen dort an; die dynamische Stärke (CHAOS-187) kommt als `strengthLevel` aus `BoardGame`. Minispiel-Eingaben erzeugt nicht der
 * Server, sondern der Host (CHAOS-180, ADR-020 §3).
 */
import {
  answerBoardPrompt,
  boardAiReadyDelay,
  boardAiStyleParams,
  boardAiStrengthValue,
  createBoardAiSeat,
  planBoardDuel,
  type BoardAiDuelPlan,
  type BoardAiSeat,
  type BoardDefinition,
  type GameState,
  type Prompt,
} from '@chaos-party/game-core';
import type {
  AiPersonality,
  AiStrength,
  ControllerBoardInfo,
  PromptInfo,
  SlotNumber,
} from '@chaos-party/protocol';

/** Was ein KI-Sitz zu einem offenen Prompt sieht (wie der Kontext eines Controllers). */
export interface AiPromptRequest {
  readonly slot: SlotNumber;
  readonly strength: AiStrength;
  /**
   * Aktuelle Stärke `s` (0 = leicht … 1 = schwer, CHAOS-187). Bei „dynamisch“ der Stand nach dem
   * letzten Rundenende; fehlt = aus `strength`.
   */
  readonly strengthLevel?: number | undefined;
  /** Spielstil (CHAOS-186); fehlt, solange keiner vergeben ist. */
  readonly personality?: AiPersonality | undefined;
  /** Offener Prompt dieses Platzes mit Optionen und Restzeit. */
  readonly prompt: PromptInfo;
  /**
   * Option, die game-core bei abgelaufener Frist wählt. Nicht immer selbst wählbar (Reaktion:
   * `none`); {@link safeOption} liefert eine angebotene.
   */
  readonly defaultOption: string;
  /** Eigener Stand (Münzen, Trophäen, Items, Runde). */
  readonly board: ControllerBoardInfo;
  /**
   * Was am Bildschirm zu sehen ist (CHAOS-181): Brett, Figuren, Münzen, Trophäen-Felder,
   * sichtbare Fallen, dazu der Prompt in game-core-Form. Die Brett-KI liest daraus nur
   * Öffentliches, nie künftige Würfel (`state.internal`).
   */
  readonly game: {
    readonly prompt: Prompt;
    readonly state: GameState;
    readonly board: BoardDefinition;
  };
}

/** Antwort eines KI-Sitzes: gewählte Option und Denkpause bis zur Antwort. */
export interface AiDecision {
  /** `null` = bewusst nicht antworten (Reaktion verpasst); dann entscheidet die Frist. */
  readonly option: string | null;
  /** Denkpause in ms ab dem Öffnen des Prompts bzw. dem Fortsetzen nach einer Pause. */
  readonly delayMs: number;
}

/** Münzklau-Duell aus Sicht eines KI-Sitzes (CHAOS-262). */
export interface AiDuelRequest {
  readonly slot: SlotNumber;
  readonly strength: AiStrength;
  readonly strengthLevel?: number | undefined;
  readonly personality?: AiPersonality | undefined;
  readonly role: 'attacker' | 'target';
  readonly hasShield: boolean;
  readonly introMs: number;
  readonly playMs: number;
}

/** Entscheidungslogik der KI-Sitze. Muss deterministisch sein (ADR-020 §8). */
export interface AiSeatPolicy {
  decide(request: AiPromptRequest): AiDecision;
  /** Denkpause bis „Bereit“ in der Minispiel-Anleitung (CHAOS-214). */
  readyDelayMs(slot: SlotNumber, strength: AiStrength, strengthLevel?: number): number;
  /** Eingaben im Münzklau-Duell (CHAOS-262), einmal je Duell gefragt; fehlt = drückt nicht. */
  duel?(request: AiDuelRequest): BoardAiDuelPlan;
}

/** Erzeugt die Politik einer Partie aus ihrem Seed (Ströme beginnen je Partie neu). */
export type AiPolicyFactory = (gameSeed: number) => AiSeatPolicy;

/**
 * Brett-KI (CHAOS-181): je KI-Platz eigene Zufallsströme aus Partie-Seed und Platz
 * (ADR-020 §8), Parameter aus Stärke und Spielstil (`boardAiStyleParams`, CHAOS-186; bei
 * „dynamisch“ die aktuelle Stärke `strengthLevel`, CHAOS-187). Die Denkpause bis „Bereit“
 * hängt nur an der Stärke.
 */
export function createBoardAiPolicy(gameSeed: number): AiSeatPolicy {
  const seats = new Map<SlotNumber, BoardAiSeat>();
  const seatOf = (slot: SlotNumber): BoardAiSeat => {
    let seat = seats.get(slot);
    if (!seat) {
      seat = createBoardAiSeat(gameSeed, slot);
      seats.set(slot, seat);
    }
    return seat;
  };
  const paramsOf = (strength: AiStrength, level: number | undefined, personality?: AiPersonality) =>
    boardAiStyleParams(level ?? boardAiStrengthValue(strength), personality);
  return {
    decide: (request) =>
      answerBoardPrompt(seatOf(request.slot), {
        prompt: request.game.prompt,
        state: request.game.state,
        board: request.game.board,
        params: paramsOf(request.strength, request.strengthLevel, request.personality),
        remainingMs: request.prompt.remainingMs,
      }),
    readyDelayMs: (slot, strength, level) =>
      boardAiReadyDelay(seatOf(slot), paramsOf(strength, level)),
    duel: ({ slot, strength, strengthLevel, personality, ...input }) =>
      planBoardDuel(seatOf(slot), {
        ...input,
        params: paramsOf(strength, strengthLevel, personality),
      }),
  };
}

/** Feste Denkpause der Test-Politik, mitten im Bereich von `decisionMs` (ADR-020 §6). */
export const PLACEHOLDER_DECISION_MS = 1200;
/** Feste Pause der Test-Politik bis „Bereit“ in der Minispiel-Anleitung. */
export const PLACEHOLDER_READY_MS = 1000;

/**
 * Sichere Wahl: die Standardoption, wenn der Prompt sie anbietet, sonst die erste Option. Die
 * Standardoption ist nicht immer wählbar (Reaktion: `none` gilt nur bei abgelaufener Frist).
 */
export function safeOption(prompt: PromptInfo, defaultOption: string): string {
  if (prompt.options.some((option) => option.id === defaultOption)) return defaultOption;
  return prompt.options[0]?.id ?? defaultOption;
}

/**
 * Feste Test-Politik (bis CHAOS-181 der Standard): wählt nach einer festen Denkpause die sichere
 * Option ({@link safeOption}). Für Tests, die genaue Zeiten brauchen.
 */
export const PLACEHOLDER_AI_POLICY: AiSeatPolicy = {
  decide: (request) => ({
    option: safeOption(request.prompt, request.defaultOption),
    delayMs: PLACEHOLDER_DECISION_MS,
  }),
  readyDelayMs: () => PLACEHOLDER_READY_MS,
};

/** Plan eines KI-Sitzes für das laufende Duell; Zeiten relativ zum Beginn der Drückphase. */
export interface AiDuelState {
  readonly mashAt: readonly number[];
  readonly shieldAt: number | null;
  /** Nächster Drücker in `mashAt`. */
  next: number;
}

/** Geplante Antwort eines KI-Sitzes (Server-intern). */
export interface AiPending {
  /** Wofür: `prompt:<id>` bzw. `ready:<runde>`; ändert sich der Anlass, wird neu geplant. */
  readonly key: string;
  readonly dueAt: number;
  /** Bei `prompt:*` die gewählte Option. */
  readonly option?: string | undefined;
  /** Rückfall auf die sichere Option ({@link safeOption}) nach einer abgewiesenen Antwort. */
  readonly fallback: boolean;
  /** Schon geantwortet: nichts mehr tun, bis sich der Anlass ändert. */
  readonly done: boolean;
}
