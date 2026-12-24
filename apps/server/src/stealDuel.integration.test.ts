/**
 * Münzklau-Duell (CHAOS-262) über die echte Session: Knöpfe A/B werden zu Drückern und Schild,
 * der Host bekommt keine `input`-Nachrichten, KI-Plätze spielen beide Rollen, Pause und
 * „Mehr Zeit zum Reagieren“ wirken.
 */
import { DEFAULT_RULES, STEAL_DUEL_RULE, withStealDuel } from '@chaos-party/game-core';
import {
  createMessage,
  type AiStrength,
  type BoardEvent,
  type ContextMessage,
  type SlotNumber,
} from '@chaos-party/protocol';
import { describe, expect, it } from 'vitest';
import { MORE_DUEL_INTRO_MS, rulesForGame } from './game.ts';
import { parseStealDuel } from './stealDuel.ts';
import { Harness, TICK_MS } from './testHarness.ts';

const RULES = withStealDuel(STEAL_DUEL_RULE, {
  ...DEFAULT_RULES,
  // Viele Klaus und Schilde, damit jeder Seed schnell ein Duell bringt.
  items: {
    ...DEFAULT_RULES.items,
    startItems: 2,
    weights: { 'double-dice': 0, 'coin-steal': 3, trap: 0, shield: 1 },
  },
});

function game(humans: number, seed: number, ai: AiStrength[] = [], moreTime = false): Harness {
  const h = new Harness(
    { game: { seed, rounds: 6, minigames: [], rules: RULES } },
    { useItems: true, reaction: 'brace' },
    seed,
  );
  h.host();
  for (let id = 1; id <= humans; id++) h.join(id);
  ai.forEach((strength, i) => {
    h.aiSeat((humans + i + 1) as SlotNumber, strength);
  });
  if (moreTime) h.configureReactionTime(true);
  for (let id = 1; id <= humans; id++) h.ready(id);
  h.start();
  return h;
}

const duelOf = (h: Harness) => h.boards.at(-1)?.view.duel;

function untilDuel(h: Harness, where: (h: Harness) => boolean = () => true) {
  h.runUntil((x) => {
    const duel = duelOf(x);
    return duel !== undefined && duel.result === undefined && where(x);
  });
  const duel = duelOf(h);
  if (!duel) throw new Error('Kein Duell');
  return duel;
}

const contextOf = (h: Harness, slot: SlotNumber): ContextMessage => {
  const context = h.contexts.get(slot)?.context;
  if (!context) throw new Error(`Kein Kontext für ${String(slot)}`);
  return context;
};

function press(h: Harness, slot: SlotNumber, button: 'a' | 'b' = 'a'): void {
  const controller = h.controllerOf(slot);
  h.send(controller.id, createMessage('press', { slot, seq: ++controller.seq, button }));
  h.send(controller.id, createMessage('release', { slot, seq: ++controller.seq, button }));
}

const resolved = (h: Harness) =>
  h.events.filter(
    (e): e is Extract<BoardEvent, { type: 'duel-resolved' }> => e.type === 'duel-resolved',
  );

describe('Münzklau-Duell über die Session (CHAOS-262)', () => {
  it('bietet Dieb und Opfer Knopf A an, sonst niemandem, und zählt nur Drücker nach der Ansage', () => {
    const h = game(3, 7);
    const duel = untilDuel(h, (x) => {
      const target = duelOf(x)?.target;
      const player = x.boards.at(-1)?.view.players.find((p) => p.slot === target);
      return player?.items.includes('shield') === false;
    });
    const { attacker, target } = duel;
    const other = ([1, 2, 3] as const).find((s) => s !== attacker && s !== target) ?? 1;
    expect(contextOf(h, attacker)).toMatchObject({
      layout: 'joystick-buttons',
      actions: ['button-a'],
      board: { duel: { role: 'attacker', opponent: { slot: target }, presses: 0 } },
    });
    expect(contextOf(h, target)).toMatchObject({
      actions: ['button-a'],
      board: { duel: { role: 'target', opponent: { slot: attacker } } },
    });
    expect(contextOf(h, other).board?.duel).toBeUndefined();
    expect(contextOf(h, other)).toMatchObject({ layout: 'board', actions: [] });

    press(h, attacker);
    expect(h.session.snapshot().game?.state.duel?.presses.attacker).toBe(0);
    h.runUntil((x) => duelOf(x)?.startsInMs === 0);
    const boards = h.boards.length;
    const stake = duel.stake;
    while (duelOf(h)?.result === undefined) {
      press(h, attacker);
      if (h.clock % 200 === 0) press(h, target);
      h.tick();
    }
    const last = resolved(h).at(-1);
    expect(last?.presses.attacker).toBeGreaterThan((last?.presses.target ?? 0) * 1.5);
    expect(last).toMatchObject({ attacker, target, by: 'mash', stake });
    expect(last?.amount).toBeGreaterThan(stake / 2);
    // Drücker lösen je Takt höchstens eine Nachricht an den Host aus, nie `input`.
    expect(h.boards.length - boards).toBeLessThanOrEqual(STEAL_DUEL_RULE.playMs / TICK_MS + 2);
    expect(h.hostInputs).toEqual([]);

    // Weiterdrücken in der Ergebnisanzeige ist kein Fehler.
    press(h, attacker);
    press(h, target);
    expect(h.errors).toEqual([]);
    expect(contextOf(h, target)).toMatchObject({
      layout: 'board',
      actions: [],
      board: { duel: { result: 'mash', amount: last?.amount } },
    });
    h.runUntil((x) => x.openPrompt('roll')?.slot === attacker);
    expect(contextOf(h, attacker).board?.duel).toBeUndefined();
  });

  it('Knopf B zieht den Schild sofort', () => {
    const h = game(3, 11);
    untilDuel(h, (x) => {
      const target = duelOf(x)?.target;
      return target !== undefined && contextOf(x, target).actions.includes('button-b');
    });
    const { target, startsInMs } = duelOf(h) ?? { target: 1 as const, startsInMs: 0 };
    expect(startsInMs).toBeGreaterThan(0);
    press(h, target, 'b');
    expect(resolved(h).at(-1)).toMatchObject({ target, by: 'shield', amount: 0 });
    expect(h.errors).toEqual([]);
  });

  it('ganze Partien mit KI: beide Rollen drücken, gleicher Seed = gleiche Partie', () => {
    const play = () => {
      const h = game(1, 5, ['leicht', 'mittel', 'schwer']);
      h.runToEnd();
      return h;
    };
    const h = play();
    expect(h.gamePhase).toBe('game-results');
    expect(h.session.snapshot().aiRejected).toBe(0);
    const duels = resolved(h).filter((d) => d.by === 'mash');
    expect(duels.some((d) => d.attacker !== 1 && d.presses.attacker > 8)).toBe(true);
    expect(duels.some((d) => d.target !== 1 && d.presses.target > 8)).toBe(true);
    // Der Harness-Bot des Menschen drückt nie: Seine Seite bleibt bei 0.
    for (const d of duels) {
      if (d.attacker === 1) expect(d.presses.attacker).toBe(0);
      if (d.target === 1) expect(d.presses.target).toBe(0);
    }
    expect(play().events).toEqual(h.events);
  });

  it('Pause mitten im Duell: nichts zählt, danach drückt auch die KI weiter', () => {
    const h = game(1, 5, ['schwer']);
    untilDuel(h, (x) => (duelOf(x)?.startsInMs ?? 1) === 0);
    for (let i = 0; i < 10; i++) h.tick();
    const ai = (d: ReturnType<typeof duelOf>) =>
      d?.attacker === 2 ? d.presses.attacker : (d?.presses.target ?? 0);
    const before = ai(duelOf(h));
    expect(before).toBeGreaterThan(0);
    h.pause();
    const remaining = duelOf(h)?.remainingMs;
    for (let i = 0; i < 30; i++) h.tick();
    expect(duelOf(h)?.remainingMs).toBe(remaining);
    h.resume();
    h.runUntil((x) => duelOf(x)?.result !== undefined);
    const total = ai(duelOf(h));
    expect(total).toBeGreaterThan(before + 5);
    expect(total).toBeLessThan(40);
  });

  it('getrenntes Handy hält das Duell nicht auf', () => {
    const h = game(2, 7);
    const { target } = untilDuel(h);
    h.disconnect(h.controllerOf(target).id);
    const opened = h.clock;
    h.runUntil((x) => duelOf(x)?.result !== undefined);
    expect(h.clock - opened).toBeLessThanOrEqual(
      STEAL_DUEL_RULE.introMs + STEAL_DUEL_RULE.playMs + TICK_MS,
    );
  });

  it('„Mehr Zeit zum Reagieren“ verlängert nur die Ansage', () => {
    const h = game(2, 7, [], true);
    untilDuel(h);
    expect(h.events.find((e) => e.type === 'duel-opened')).toMatchObject({
      introMs: MORE_DUEL_INTRO_MS,
      playMs: STEAL_DUEL_RULE.playMs,
    });
    expect(rulesForGame(DEFAULT_RULES, true).items).toEqual(DEFAULT_RULES.items);
  });

  it('Schalter MUENZKLAU_DUELL', () => {
    expect(parseStealDuel(undefined)).toEqual(STEAL_DUEL_RULE);
    expect(parseStealDuel(' AN ')).toEqual(STEAL_DUEL_RULE);
    expect(parseStealDuel('0')).toBeNull();
    expect(parseStealDuel('aus')).toBeNull();
    expect(parseStealDuel('vielleicht')).toBeUndefined();
  });
});
