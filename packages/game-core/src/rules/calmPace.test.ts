/** Ruhiges Tempo und „Weiter“ am Zugende (CHAOS-261). */
import { describe, expect, it } from 'vitest';
import type { GameEvent, GameState } from '../types.ts';
import { CALM_PACING, DEFAULT_RULES, withCalmPace } from './defaults.ts';
import { turnOutcomeTitle } from './labels.ts';
import { step } from './machine.ts';
import {
  chain,
  choose,
  newGame,
  ofType,
  run,
  scriptedOption,
  settle,
  startToRoll,
  tick,
} from './testUtils.ts';

const TIMEOUT = 15_000;

/** Bis zum ersten „Weiter“ spielen; alle übrigen Pausen 0. */
function toContinue(): GameState {
  let state = startToRoll(newGame({ rules: { pacing: { continueTimeoutMs: TIMEOUT } } })).state;
  for (let i = 0; i < 50 && state.prompt?.kind !== 'continue'; i++) {
    const prompt = state.prompt;
    if (!prompt) throw new Error('kein Prompt');
    const option = prompt.kind === 'roll' ? 'roll' : scriptedOption(prompt);
    state = chain(state, (s) => choose(s, option), settle).state;
  }
  return state;
}

describe('„Weiter“ am Zugende', () => {
  it('der Zug endet erst mit dem Tipp', () => {
    const state = toContinue();
    const slot = state.activeSlot;
    expect(state.prompt).toMatchObject({ kind: 'continue', slot, defaultOption: 'continue' });
    expect(state.phase).toBe('space-event');
    const waiting = tick(state, state.now + TIMEOUT - 1);
    expect(waiting.state.prompt?.id).toBe(state.prompt?.id);
    const done = chain(waiting.state, (s) => choose(s, 'continue'), settle);
    expect(done.state.activeSlot).not.toBe(slot);
    expect(done.state.prompt?.kind).toBe('roll');
  });

  it('ohne Tipp geht es nach der Frist weiter, ohne Meldung', () => {
    const state = toContinue();
    const done = chain(state, (s) => tick(s, state.now + TIMEOUT), settle);
    expect(done.state.activeSlot).not.toBe(state.activeSlot);
    expect(ofType(done.events, 'player-auto')).toEqual([]);
  });

  it('nur der Spieler am Zug darf weitertippen', () => {
    const state = toContinue();
    const result = step(state, {
      type: 'choose',
      slot: state.activeSlot === 1 ? 2 : 1,
      promptId: state.prompt?.id ?? 0,
      option: 'continue',
      at: state.now,
    });
    expect(result.ok).toBe(false);
  });

  it('Pause hält die Frist an', () => {
    const state = toContinue();
    const at = state.now + 5000;
    const paused = run(state, { type: 'pause', at }).state;
    const later = tick(paused, at + 60_000).state;
    expect(later.prompt?.kind).toBe('continue');
  });

  it('Standardregeln bleiben ohne Bestätigung', () => {
    expect(DEFAULT_RULES.pacing.continueTimeoutMs ?? 0).toBe(0);
  });
});

describe('withCalmPace', () => {
  it('ändert nur das Tempo und macht keine Pause kürzer', () => {
    const calm = withCalmPace();
    expect({ ...calm, pacing: null }).toEqual({ ...DEFAULT_RULES, pacing: null });
    for (const [key, ms] of Object.entries(CALM_PACING)) {
      const before = DEFAULT_RULES.pacing[key as keyof typeof CALM_PACING] ?? 0;
      expect(ms, key).toBeGreaterThanOrEqual(before);
    }
  });
});

describe('turnOutcomeTitle', () => {
  const coins = (slot: 1 | 2, delta: number) =>
    ({ type: 'coins-changed', slot, delta }) as unknown as GameEvent;
  it.each<[string, GameEvent[]]>([
    ['Zug geschafft!', []],
    ['+3 Münzen', [coins(1, 3), coins(2, 5)]],
    ['−1 Münze', [coins(1, -1)]],
    ['Neues Item: Schild', [{ type: 'item-gained', slot: 1, item: 'shield' }]],
    [
      'Falle erwischt: −4 Münzen',
      [{ type: 'trap-triggered', slot: 1 } as unknown as GameEvent, coins(1, -4)],
    ],
  ])('%s', (title, events) => {
    expect(turnOutcomeTitle(events, 1)).toBe(title);
  });
});
