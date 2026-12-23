/**
 * Ganze Partien mit KI (CHAOS-184): 1 Mensch + 3 KI mit den Standardregeln (10 Runden, echte
 * Minispiel-Rotation) vom Start bis zum Endstand und weiter über „Nochmal spielen“, dazu die
 * Fehlerfälle mitten im KI-Zug. Brett-KI wie im Spiel (`createBoardAiPolicy`), synthetischer
 * Host für die Minispiele, künstliche Uhr, feste Seeds. Die Minispiel-Bots laufen im Host; sie
 * prüft `pnpm --filter @chaos-party/apple-host bots --full --ki 3`.
 */
import { rotationInfos } from '@chaos-party/minigames/catalog';
import type { AiStrength, SlotNumber } from '@chaos-party/protocol';
import { describe, expect, it } from 'vitest';
import {
  assertContiguousEvents,
  Harness,
  INTEGRATION_SEEDS,
  playMinigameAsHost,
  pressInMinigame,
  TICK_MS,
} from './testHarness.ts';

const STRENGTHS: readonly AiStrength[] = ['leicht', 'dynamisch', 'schwer'];
const AI_SLOTS: readonly SlotNumber[] = [2, 3, 4];

interface Match {
  readonly h: Harness;
  /** Spielt mit Eingaben und Minispiel-Ergebnissen, bis `done` gilt. */
  runUntil(done: (h: Harness) => boolean): void;
  /** Bis zum Endstand der laufenden Partie. */
  runToResults(): void;
  /** Host-Tab neu geladen: neuer synthetischer Host ohne Erinnerung an die Partie. */
  reloadHost(): void;
}

/** Partie mit Standardregeln: 1 Mensch auf Platz 1, KI auf Platz 2–4. */
function startMatch(seed: number): Match {
  const h = new Harness({ game: { seed } }, { useItems: true, reaction: 'brace' }, seed);
  h.host();
  h.join(1);
  STRENGTHS.forEach((strength, index) => {
    h.aiSeat((index + 2) as SlotNumber, strength);
  });
  h.ready(1);
  h.start();
  let host = { sent: new Set<number>(), startedAt: new Map<number, number>() };
  let pressed = new Map<SlotNumber, number>();
  let round = 0;
  const onTick = (x: Harness) => {
    const view = x.boards.at(-1)?.view;
    if (view && view.round !== round) {
      // Neue Runde; nach „Nochmal spielen“ zählt sie wieder ab 1.
      if (view.round < round) host = { sent: new Set(), startedAt: new Map() };
      round = view.round;
      pressed = new Map();
    }
    pressInMinigame(x, pressed);
    playMinigameAsHost(x, host);
  };
  const runUntil = (done: (x: Harness) => boolean) => {
    h.runUntil(done, 200_000, onTick);
  };
  return {
    h,
    runUntil,
    runToResults: () => {
      runUntil((x) => x.gamePhase === 'game-results');
    },
    reloadHost: () => {
      host = { sent: host.sent, startedAt: new Map() };
      h.reloadHost();
    },
  };
}

function idle(h: Harness, ms: number): void {
  for (let t = 0; t < ms; t += TICK_MS) h.tick();
}

const promptOf = (h: Harness) => h.boards.at(-1)?.view.prompt ?? null;
const onAiTurn = (h: Harness) => {
  const slot = promptOf(h)?.slot;
  return slot !== undefined && AI_SLOTS.includes(slot);
};

function fingerprint(h: Harness) {
  return { events: h.events, ranking: h.boards.at(-1)?.view.ranking, endedAt: h.clock };
}

/** Was in jeder sauberen Partie gelten muss. */
function expectCleanMatch(h: Harness): void {
  expect(h.gamePhase).toBe('game-results');
  const view = h.boards.at(-1)?.view;
  expect(view?.ranking).toHaveLength(4);
  expect(h.session.snapshot().aiRejected).toBe(0);
  expect(h.acks.every((ack) => ack.accepted)).toBe(true);
  // KI-Plätze würfeln und wählen immer selbst. Nur ein Reaktionsfenster darf eine KI verpassen
  // (Option `none`), wie ein Mensch.
  const automatic = h.events.filter(
    (event) =>
      event.type === 'player-auto' && AI_SLOTS.includes(event.slot) && event.option !== 'none',
  );
  expect(automatic).toEqual([]);
  expect(h.errors).toEqual([]);
  assertContiguousEvents(h);
}

describe('Ganze Partie 1 Mensch + 3 KI (CHAOS-184)', () => {
  it('Standardregeln bis zum Endstand, dann „Nochmal spielen“; gleicher Seed → gleicher Verlauf', () => {
    const play = () => {
      const match = startMatch(INTEGRATION_SEEDS.four);
      const { h } = match;
      match.runToResults();
      expectCleanMatch(h);
      const first = fingerprint(h);

      // Zehn Runden, je Runde ein Zug pro Platz und ein angenommenes Minispiel der Rotation.
      const view = h.boards.at(-1)?.view;
      expect([view?.round, view?.rounds]).toEqual([10, 10]);
      for (const slot of [1, ...AI_SLOTS]) {
        const turns = h.events.filter((e) => e.type === 'turn-started' && e.slot === slot);
        expect(turns).toHaveLength(10);
      }
      expect(h.acks).toHaveLength(10);
      const rotation = rotationInfos().map((info) => info.id);
      const played = new Set(h.boards.flatMap((b) => b.view.minigame?.id ?? []));
      expect(rotation.filter((id) => played.has(id)).length).toBeGreaterThan(5);

      h.rematch();
      expect(h.lobby?.players.map((p) => [p.slot, p.kind ?? 'human', p.strength])).toEqual([
        [1, 'human', undefined],
        [2, 'ai', 'leicht'],
        [3, 'ai', 'dynamisch'],
        [4, 'ai', 'schwer'],
      ]);
      h.ready(1);
      h.start();
      expect(h.gamePhase).not.toBe('game-results');
      match.runToResults();
      expectCleanMatch(h);
      expect(h.acks).toHaveLength(20);
      return { first, both: fingerprint(h) };
    };
    const a = play();
    const b = play();
    expect(b.first).toEqual(a.first);
    expect(b.both).toEqual(a.both);
  });
});

describe('Fehlerfälle im KI-Zug (CHAOS-184)', () => {
  it('der einzige Mensch trennt sich, während die KI dran ist: Pause, dann geht derselbe Zug weiter', () => {
    const match = startMatch(INTEGRATION_SEEDS.three);
    const { h } = match;
    match.runUntil(onAiTurn);
    const prompt = promptOf(h);
    const events = h.events.length;
    h.disconnect(1);
    expect(h.session.snapshot().pausedBy).toBe('no-humans');
    idle(h, 60_000);
    expect(h.events).toHaveLength(events);
    h.reconnect(1, 11);
    expect(h.session.snapshot().pausedBy).toBeNull();
    expect(promptOf(h)).toMatchObject({ id: prompt?.id, slot: prompt?.slot });
    match.runToResults();
    expectCleanMatch(h);
  });

  it('der Host lädt mitten im KI-Zug neu: derselbe Prompt bleibt offen, die Partie läuft zu Ende', () => {
    const match = startMatch(INTEGRATION_SEEDS.two);
    const { h } = match;
    match.runUntil(onAiTurn);
    const prompt = promptOf(h);
    match.reloadHost();
    expect(h.session.snapshot().pausedBy).toBeNull();
    expect(promptOf(h)).toMatchObject({ id: prompt?.id, slot: prompt?.slot });
    // Der neue Host kennt die KI-Plätze samt Stärke und Stil aus dem Brett-Stand.
    const players = h.boards.at(-1)?.view.players ?? [];
    expect(players.map((p) => p.strength)).toEqual([undefined, ...STRENGTHS]);
    expect(players.slice(1).every((p) => p.personality !== undefined)).toBe(true);
    match.runToResults();
    expectCleanMatch(h);
  });

  it('der Host lädt im Minispiel neu, während KI mitspielen: Ergebnis wird danach angenommen', () => {
    const match = startMatch(INTEGRATION_SEEDS.two);
    const { h } = match;
    match.runUntil((x) => x.gamePhase === 'minigame-play');
    match.reloadHost();
    expect(h.gamePhase).toBe('minigame-play');
    match.runToResults();
    expectCleanMatch(h);
    expect(h.acks).toHaveLength(10);
  });
});
