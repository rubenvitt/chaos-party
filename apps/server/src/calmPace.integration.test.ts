/**
 * Ruhiges Tempo über die echte Session (CHAOS-261): „Weiter“ beendet den Zug, die gewürfelten
 * Augen kommen am Handy an, und eine Partie mit KI oder ohne Tipps bleibt nie stehen.
 */
import { withCalmPace } from '@chaos-party/game-core';
import { describe, expect, it } from 'vitest';
import { Harness, TICK_MS } from './testHarness.ts';

const SEED = 7;

function match(ai: boolean): Harness {
  const h = new Harness(
    { game: { seed: SEED, rounds: 2, minigames: [], rules: withCalmPace() } },
    { useItems: true, reaction: 'brace' },
    SEED,
  );
  h.host();
  h.join(1);
  if (ai) h.aiSeat(2, 'dynamisch');
  else h.join(2);
  h.ready(1);
  if (!ai) h.ready(2);
  h.start();
  return h;
}

describe('ruhiges Tempo', () => {
  it('Würfelzahl steht im Kontext, „Weiter“ kommt und nennt das Ergebnis', () => {
    const h = match(false);
    h.runUntil((x) => x.openPrompt('continue') !== null);
    const open = h.openPrompt('continue');
    if (!open) throw new Error('kein „Weiter“');
    expect(open.prompt.title.length).toBeGreaterThan(0);
    expect(open.prompt.options.map((o) => o.label)).toEqual(['Weiter']);
    const total = h.events.find((e) => e.type === 'dice-rolled')?.total;
    const board = h.contexts.get(open.slot)?.context.board;
    expect(board?.rolled).toBe(total);
  });

  it('ohne Tipp geht es nach 15 s weiter', () => {
    const h = match(false);
    h.runUntil((x) => x.openPrompt('continue') !== null);
    const open = h.openPrompt('continue');
    // Ohne Antwort laufen lassen: nur die Uhr, keine Bots.
    const until = h.clock + 15_000 + 2 * TICK_MS;
    while (h.clock < until) h.tick();
    expect(h.openPrompt('continue')?.prompt.id).not.toBe(open?.prompt.id);
  });

  it.each([true, false])('ganze Partie bis zum Endstand (KI: %s)', (ai) => {
    const h = match(ai);
    h.runToEnd();
    expect(h.gamePhase).toBe('game-results');
  });
});
