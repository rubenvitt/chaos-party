import { describe, expect, it } from 'vitest';
import type { ControllerBoardInfo, PromptInfo } from '@chaos-party/protocol';
import type { SlotContext } from '../state/reducer.ts';
import { activatePrompt } from './countdown.ts';
import { cueFor, NO_TURN, ownTurnKey, turnMoment, type TurnMoment } from './turnSignals.ts';

const board: ControllerBoardInfo = {
  gamePhase: 'turn-start',
  round: 2,
  rounds: 5,
  coins: 10,
  trophies: 0,
  items: [],
  activeSlot: 1,
  paused: false,
  character: 'robot',
  minigameWins: 0,
};

function context(extra: Partial<ControllerBoardInfo> = {}, kind?: PromptInfo['kind']): SlotContext {
  return {
    phase: 'board',
    layout: 'board',
    actions: [],
    board: { ...board, ...extra },
    ...(kind && {
      prompt: activatePrompt(
        { id: 7, slot: 1, kind, title: 'x', options: [], remainingMs: null },
        undefined,
        0,
      ),
    }),
  };
}

describe('ownTurnKey', () => {
  it('nur während des eigenen Zugs', () => {
    expect(ownTurnKey(context(), 1)).toBe('2:1');
    expect(ownTurnKey(context(), 2)).toBeNull();
    expect(ownTurnKey(context({ paused: true }), 1)).toBeNull();
    expect(ownTurnKey(context({ gamePhase: 'minigame-play' }), 1)).toBeNull();
    expect(ownTurnKey(undefined, 1)).toBeNull();
  });
});

describe('Signale', () => {
  const start = turnMoment(context(), 1, undefined);
  const roll = turnMoment(context({ gamePhase: 'roll' }, 'roll'), 1, undefined);
  const sent: TurnMoment = turnMoment(context({ gamePhase: 'roll' }, 'roll'), 1, {
    promptId: 7,
    option: 'roll',
  });

  it('Zugbeginn, Entscheidung, Quittung', () => {
    expect(cueFor(NO_TURN, start)).toBe('turn');
    expect(cueFor(start, start)).toBeNull();
    expect(cueFor(start, roll)).toBe('decide');
    expect(cueFor(roll, sent)).toBe('sent');
    expect(cueFor(sent, sent)).toBeNull();
  });

  it('kommt alles zugleich (Wiederverbindung), zählt der Zugbeginn', () => {
    expect(cueFor(NO_TURN, roll)).toBe('turn');
  });

  it('„Weiter“ meldet sich nicht als neue Aufgabe, der Tipp darauf aber schon', () => {
    const open = turnMoment(context({ gamePhase: 'space-event' }, 'continue'), 1, undefined);
    expect(cueFor(start, open)).toBeNull();
    expect(cueFor(open, { ...open, locked: true })).toBe('sent');
  });

  it('Angriffe lösen hier nichts aus (eigenes Signal, CHAOS-122)', () => {
    const attacked = turnMoment(
      context({ gamePhase: 'reaction-window', activeSlot: 2 }, 'reaction'),
      1,
      undefined,
    );
    expect(attacked).toEqual(NO_TURN);
  });
});
