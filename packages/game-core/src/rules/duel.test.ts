import { describe, expect, it } from 'vitest';
import { createBoardAiSeat, mashTimes, planBoardDuel } from '../ai/index.ts';
import { boardAiParams } from '../ai/strength.ts';
import { createRng } from '../rng.ts';
import type { GameState, ItemKind, Slot } from '../types.ts';
import { withRules, withStealDuel, ZERO_PACING } from './defaults.ts';
import { DUEL_BURST, DUEL_MAX_RATE, duelLoss } from './duel.ts';
import { step } from './machine.ts';
import { simulateGame } from './simulate.ts';
import { loopBoard } from './testBoards.ts';
import {
  activeSlot,
  choose,
  deepFreeze,
  newGame,
  ofType,
  patchPlayer,
  patchState,
  playerAt,
  run,
  settle,
  startToRoll,
  TEST_RULES,
  tick,
  type Run,
} from './testUtils.ts';
import { toPublicView } from './view.ts';

const INTRO = 2000;
const PLAY = 4000;
const RULES = withStealDuel(
  { introMs: INTRO, playMs: PLAY, leadFactor: 2 },
  withRules(
    { items: { stealAmount: 6 }, pacing: { ...ZERO_PACING, spaceEventMs: 1500 } },
    TEST_RULES,
  ),
);

interface Setup extends Run {
  readonly attacker: Slot;
  readonly target: Slot;
  readonly third: Slot;
  readonly openedAt: number;
}

/** Dieb hat das Ziel gewählt; das Duell ist offen (Ansage). */
function openDuel(targetItems: ItemKind[] = [], targetCoins = 10): Setup {
  const s0 = startToRoll(
    newGame({ board: loopBoard(['start', 'start']), ruleSet: RULES, players: 3 }),
  ).state;
  const attacker = activeSlot(s0);
  const [target, third] = ([1, 2, 3] as const).filter((slot) => slot !== attacker) as [Slot, Slot];
  let s = patchPlayer(s0, attacker, { items: ['coin-steal'] });
  s = patchPlayer(s, target, { items: targetItems, coins: targetCoins });
  s = settle(patchState(s, { phase: 'turn-start', prompt: null, resumeAt: s.now })).state;
  s = choose(s, 'item:coin-steal').state;
  const openedAt = s.now + 100;
  return { ...choose(s, `slot:${String(target)}`, openedAt), attacker, target, third, openedAt };
}

/** `count` Drücker im Abstand `gap` ab `from`. */
function mash(state: GameState, slot: Slot, count: number, from: number, gap = 100): GameState {
  let s = state;
  for (let i = 0; i < count; i++) {
    s = run(s, { type: 'duel', slot, action: 'mash', at: from + i * gap }).state;
  }
  return s;
}

describe('duelLoss', () => {
  it('Gleichstand halbiert, Vorsprung verschiebt, ohne Drücker des Diebs nichts', () => {
    expect(duelLoss(5, { attacker: 20, target: 20 }, 2)).toBe(2);
    expect(duelLoss(6, { attacker: 20, target: 20 }, 2)).toBe(3);
    expect(duelLoss(5, { attacker: 30, target: 20 }, 2)).toBe(4);
    expect(duelLoss(5, { attacker: 20, target: 0 }, 2)).toBe(5);
    expect(duelLoss(5, { attacker: 20, target: 35 }, 2)).toBe(0);
    expect(duelLoss(5, { attacker: 0, target: 0 }, 2)).toBe(0);
    expect(duelLoss(0, { attacker: 9, target: 0 }, 2)).toBe(0);
  });

  it('bleibt zwischen 0 und Einsatz und steigt mit den Drückern des Diebs', () => {
    for (let stake = 1; stake <= 9; stake++) {
      let last = 0;
      for (let a = 0; a <= 60; a++) {
        const loss = duelLoss(stake, { attacker: a, target: 25 }, 2);
        expect(loss).toBeGreaterThanOrEqual(last);
        expect(loss).toBeLessThanOrEqual(stake);
        last = loss;
      }
      expect(last).toBe(stake);
    }
  });
});

describe('Münzklau-Duell', () => {
  it('öffnet statt des Reaktionsfensters ohne Prompt, mit Ansage und Drückphase', () => {
    const { state, events, attacker, target, openedAt } = openDuel();
    expect(events).toEqual([
      { type: 'item-used', slot: attacker, item: 'coin-steal', target },
      { type: 'duel-opened', attacker, target, stake: 6, introMs: INTRO, playMs: PLAY },
    ]);
    expect(state).toMatchObject({ phase: 'reaction-window', prompt: null, activeSlot: attacker });
    expect(state.resumeAt).toBe(openedAt + INTRO + PLAY);
    expect(toPublicView(state, openedAt + 500).duel).toEqual({
      attacker,
      target,
      stake: 6,
      presses: { attacker: 0, target: 0 },
      amount: 0,
      startsInMs: 1500,
      remainingMs: 5500,
      playMs: PLAY,
    });
  });

  it('Einsatz ist höchstens der Bestand; leerer Beutel = kein Duell', () => {
    expect(openDuel([], 3).state.duel?.stake).toBe(3);
    const empty = openDuel([], 0);
    expect(empty.state.duel).toBeUndefined();
    expect(ofType(empty.events, 'coins-stolen')).toMatchObject([{ amount: 0 }]);
    expect(settle(empty.state).state.prompt).toMatchObject({ kind: 'roll', slot: empty.attacker });
  });

  it('schnellerer Dieb bekommt mehr, danach Ergebnis und Würfel-Prompt', () => {
    const { state, attacker, target, openedAt } = openDuel();
    const from = openedAt + INTRO;
    let s = mash(state, target, 10, from);
    s = mash(s, attacker, 30, from + 1000);
    const r = tick(s, from + PLAY);
    expect(ofType(r.events, 'duel-resolved')).toEqual([
      {
        type: 'duel-resolved',
        attacker,
        target,
        stake: 6,
        presses: { attacker: 30, target: 10 },
        by: 'mash',
        amount: 6,
      },
    ]);
    expect(ofType(r.events, 'coins-stolen')).toMatchObject([
      { from: target, to: attacker, amount: 6 },
    ]);
    expect(playerAt(r.state, target).coins).toBe(4);
    expect(toPublicView(r.state).duel).toMatchObject({ result: 'mash', amount: 6, remainingMs: 0 });
    const next = tick(r.state, from + PLAY + 1500).state;
    expect(next.duel).toBeUndefined();
    expect(next.prompt).toMatchObject({ kind: 'roll', slot: attacker });
  });

  it('ohne Drücker endet es trotzdem, der Dieb bekommt nichts', () => {
    const { state, target } = openDuel();
    const r = settle(state);
    expect(playerAt(r.state, target).coins).toBe(10);
    expect(ofType(r.events, 'duel-resolved')).toMatchObject([{ amount: 0, by: 'mash' }]);
  });

  it('getrenntes Opfer hält nichts auf und verliert alles', () => {
    const { state, attacker, target, openedAt } = openDuel();
    let s = run(state, { type: 'connection', slot: target, connected: false, at: openedAt }).state;
    s = mash(s, attacker, 5, openedAt + INTRO);
    expect(playerAt(settle(s).state, target).coins).toBe(4);
  });

  it('Drücker in der Ansage zählen nicht, nach dem Ende gibt es kein Duell mehr', () => {
    const { state, attacker, openedAt } = openDuel();
    expect(mash(state, attacker, 3, openedAt).duel?.presses.attacker).toBe(0);
    const late = step(state, {
      type: 'duel',
      slot: attacker,
      action: 'mash',
      at: openedAt + INTRO + PLAY,
    });
    expect(late).toMatchObject({ ok: false, error: { code: 'wrong-phase' } });
  });

  it('begrenzt das Tempo', () => {
    const { state, attacker, openedAt } = openDuel();
    const s = mash(state, attacker, 399, openedAt + INTRO, 10);
    const presses = s.duel?.presses.attacker ?? 0;
    expect(presses).toBeGreaterThan(DUEL_MAX_RATE * 4 - 2);
    expect(presses).toBeLessThanOrEqual(DUEL_MAX_RATE * 4 + DUEL_BURST);
  });

  it('nur Dieb und Opfer drücken, Schild nur das Opfer mit Schild', () => {
    const { state, attacker, target, third, openedAt } = openDuel();
    const at = openedAt + INTRO;
    expect(step(state, { type: 'duel', slot: third, action: 'mash', at })).toMatchObject({
      error: { code: 'not-your-turn' },
    });
    for (const slot of [attacker, target]) {
      expect(step(state, { type: 'duel', slot, action: 'shield', at })).toMatchObject({
        error: { code: 'invalid-option' },
      });
    }
  });

  it('Schild beendet das Duell schon in der Ansage und wird verbraucht', () => {
    const { state, attacker, target, openedAt } = openDuel(['shield', 'trap']);
    const r = run(state, { type: 'duel', slot: target, action: 'shield', at: openedAt + 700 });
    expect(r.events).toMatchObject([
      { type: 'duel-resolved', by: 'shield', amount: 0 },
      { type: 'item-used', slot: target, item: 'shield' },
    ]);
    expect(playerAt(r.state, target)).toMatchObject({ coins: 10, items: ['trap'] });
    expect(r.state.resumeAt).toBe(openedAt + 700 + 1500);
    expect(settle(r.state).state.prompt).toMatchObject({ kind: 'roll', slot: attacker });
  });

  it('Pause hält das Duell an, danach läuft die volle Zeit weiter', () => {
    const { state, attacker, openedAt } = openDuel();
    const from = openedAt + INTRO;
    let s = mash(state, attacker, 3, from);
    s = run(s, { type: 'pause', at: from + 1000 }).state;
    expect(
      step(s, { type: 'duel', slot: attacker, action: 'mash', at: from + 5000 }),
    ).toMatchObject({
      error: { code: 'paused' },
    });
    expect(toPublicView(s, from + 9000).duel?.remainingMs).toBe(PLAY - 1000);
    s = run(s, { type: 'resume', at: from + 11_000 }).state;
    expect(toPublicView(s, from + 11_000).duel?.remainingMs).toBe(PLAY - 1000);
    s = mash(s, attacker, 2, from + 11_100);
    expect(s.duel?.presses.attacker).toBe(5);
    expect(s.resumeAt).toBe(s.duel?.endsAt);
  });

  it('Partie-Ende mitten im Duell räumt es ohne Münzen weg', () => {
    const { state, target, openedAt } = openDuel();
    const s = run(state, { type: 'end', at: openedAt + 10 }).state;
    expect(s).toMatchObject({ phase: 'game-results' });
    expect(s.duel).toBeUndefined();
    expect(playerAt(s, target).coins).toBe(10);
  });

  it('verändert den Eingangszustand nicht und bleibt JSON-fest', () => {
    const { state, attacker, openedAt } = openDuel();
    const s = deepFreeze(mash(state, attacker, 1, openedAt + INTRO));
    const command = {
      type: 'duel',
      slot: attacker,
      action: 'mash',
      at: openedAt + INTRO + 50,
    } as const;
    const copy = JSON.parse(JSON.stringify(s)) as GameState;
    expect(run(copy, command)).toEqual(run(s, command));
  });
});

describe('KI im Duell', () => {
  const plan = (strength: number, seed: number, hasShield = false) =>
    planBoardDuel(createBoardAiSeat(seed, 2), {
      role: 'target',
      hasShield,
      introMs: INTRO,
      playMs: PLAY,
      params: boardAiParams(strength),
    });

  it('ist je Seed gleich, drückt erst nach der Ansage und stärker mit mehr Stärke', () => {
    expect(plan(0.5, 7)).toEqual(plan(0.5, 7));
    const average = (strength: number) =>
      Array.from({ length: 200 }, (_, seed) => plan(strength, seed).mashAtMs.length).reduce(
        (a, b) => a + b,
      ) / 200;
    const [leicht, mittel, schwer] = [average(0), average(0.5), average(1)];
    expect(leicht).toBeLessThan(mittel);
    expect(mittel).toBeLessThan(schwer);
    expect(schwer).toBeLessThan(30);
    for (const t of plan(1, 3).mashAtMs) {
      expect(t).toBeGreaterThanOrEqual(INTRO);
      expect(t).toBeLessThan(INTRO + PLAY);
    }
  });

  it('zieht einen Schild meistens, aber nicht immer', () => {
    const shields = Array.from({ length: 200 }, (_, seed) => plan(0.5, seed, true).shieldAtMs);
    const used = shields.filter((at) => at !== null).length;
    expect(used).toBeGreaterThan(120);
    expect(used).toBeLessThan(180);
    expect(plan(1, 1).shieldAtMs).toBeNull();
  });

  it('mashTimes hält Tempo 0 und Spielzeit aus', () => {
    expect(mashTimes(createRng(1), 0, 4000)).toEqual([]);
    expect(mashTimes(createRng(1), 6, 0)).toEqual([]);
  });
});

describe('Simulation mit Duell', () => {
  it('spielt ganze Partien mit Duellen, ohne die Regel keine', () => {
    const options = {
      board: loopBoard(['item', 'coins-plus', 'item']),
      rounds: 10,
      players: 4,
    } as const;
    const on = simulateGame({ ...options, seed: 3, rules: withStealDuel() });
    expect(on.duels.length).toBeGreaterThan(0);
    expect(on.coinSteals).toBeGreaterThanOrEqual(on.duels.length);
    expect(on.reactions).toEqual({ shield: 0, brace: 0, timeout: 0 });
    expect(simulateGame({ ...options, seed: 3 }).duels).toEqual([]);
  });
});
