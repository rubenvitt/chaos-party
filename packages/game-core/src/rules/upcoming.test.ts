/**
 * Vorlade-Hinweis auf das nächste Minispiel (CHAOS-225): stimmt mit dem gezogenen Spiel überein
 * und verändert die Partie nicht.
 */
import { describe, expect, it } from 'vitest';
import type { GameState, MinigameSpec, RapidFireRules } from '../types.ts';
import { withRules, ZERO_PACING } from './defaults.ts';
import { createGame } from './machine.ts';
import { upcomingMinigame } from './minigame.ts';
import { loopBoard } from './testBoards.ts';
import { choose, NAMES, run, start, TEST_RULES, tick } from './testUtils.ts';

const SPECS: readonly MinigameSpec[] = [
  { id: 'flink-flitzer', playMs: 20_000, scoring: 'higher', family: 'rennen' },
  { id: 'wackel-floss', playMs: 30_000, scoring: 'higher', family: 'balance' },
  { id: 'zeit-zocker', playMs: 25_000, scoring: 'higher', family: 'balance' },
];
const RAPID: MinigameSpec = { id: 'schnellfeuer', playMs: 46_500, scoring: 'higher' };

interface Options {
  readonly seed?: number;
  readonly rule?: RapidFireRules;
  readonly minigames?: readonly MinigameSpec[];
}

function game({ seed = 7, rule, minigames = SPECS }: Options = {}): GameState {
  const rules = withRules(
    {
      pacing: {
        ...ZERO_PACING,
        turnStartMs: 100,
        turnEndMs: 100,
        minigameIntroMs: 100,
        minigameResultsMs: 100,
      },
    },
    TEST_RULES,
  );
  return createGame({
    board: loopBoard(['event', 'coins-plus', 'event', 'coins-plus']),
    rules: rule ? { ...rules, rapidFire: rule } : rules,
    rounds: 7,
    seed,
    players: ([1, 2, 3] as const).map((slot) => ({ slot, name: NAMES[slot - 1] ?? 'X' })),
    minigames,
    rapidFire: RAPID,
  });
}

interface Round {
  readonly round: number;
  readonly started: string;
  /** Hinweis in `turn-end` des letzten Zugs. */
  readonly atTurnEnd: string | null;
  /** Hinweis zu Beginn des letzten Zugs. */
  readonly atTurnStart: string | null;
}

/** Ganze Partie; `peek` = Hinweis nach jedem Schritt abfragen. */
function play(initial: GameState, peek = true): { rounds: Round[]; state: GameState } {
  let state = start(initial, 0).state;
  const rounds: Round[] = [];
  let atTurnEnd: string | null = null;
  let atTurnStart: string | null = null;
  for (let i = 0; i < 5_000 && state.phase !== 'game-results'; i++) {
    if (peek) {
      const hint = upcomingMinigame(state);
      const last = state.activeSlot === state.turnOrder.at(-1);
      if (!last || state.minigame) expect(hint).toBeNull();
      if (last && state.phase === 'turn-start') atTurnStart = hint;
      if (last && state.phase === 'turn-end') atTurnEnd = hint;
    }
    const minigame = state.minigame;
    if (state.phase === 'minigame-play' && minigame?.placements === null) {
      rounds.push({ round: state.round, started: minigame.id, atTurnEnd, atTurnStart });
      state = run(state, {
        type: 'minigame-result',
        minigameId: minigame.id,
        round: minigame.round,
        placements: state.players.map((p, index) => ({
          slot: p.slot,
          place: index + 1,
          score: 100 - index,
        })),
        at: state.now + 10,
      }).state;
    } else if (state.prompt) {
      state = choose(state, state.prompt.options[0]?.id ?? 'roll').state;
    } else {
      state = tick(state, state.resumeAt ?? state.now).state;
    }
  }
  return { rounds, state };
}

describe('upcomingMinigame (CHAOS-225)', () => {
  it('nennt am Ende des letzten Zugs genau das Minispiel, das dann startet', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { rounds } = play(game({ seed }));
      expect(rounds).toHaveLength(7);
      for (const entry of rounds) expect(entry.atTurnEnd).toBe(entry.started);
    }
  });

  it('nennt es schon ab Beginn des letzten Zugs, außer die Mischung wird neu gefüllt', () => {
    const { rounds } = play(game());
    // Drei Spiele je Mischung: Runde 1, 4 und 7 füllen neu.
    for (const { round, started, atTurnStart } of rounds) {
      expect(atTurnStart).toBe(round % 3 === 1 ? null : started);
    }
  });

  it('kennt Schnellfeuer aus Halbzeit und Brett-Ereignis', () => {
    const halftime = play(game({ rule: { trigger: 'halftime' } })).rounds;
    expect(halftime[3]).toMatchObject({ started: 'schnellfeuer', atTurnStart: 'schnellfeuer' });
    const event = play(game({ rule: { trigger: 'event', eventWeight: 50 } })).rounds;
    expect(event.some((entry) => entry.started === 'schnellfeuer')).toBe(true);
    for (const entry of event) expect(entry.atTurnEnd).toBe(entry.started);
  });

  it('verändert die Partie nicht', () => {
    expect(play(game()).state).toEqual(play(game(), false).state);
  });

  it('ohne Minispiele (Platzhalter) kein Hinweis', () => {
    let state = start(game({ minigames: [] }), 0).state;
    while (state.minigame === null) {
      expect(upcomingMinigame(state)).toBeNull();
      state = state.prompt
        ? choose(state, state.prompt.options[0]?.id ?? 'roll').state
        : tick(state, state.resumeAt ?? state.now).state;
    }
  });
});
