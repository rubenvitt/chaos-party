/**
 * Würfel schütteln über die echte Session (CHAOS-263): Der Server reicht die Kraft nur beim
 * eigenen offenen Wurf an den Host weiter, ändert damit nie das Ergebnis und verrät die Zahl
 * am Handy erst, wenn der Würfel auf dem großen Bildschirm liegt.
 */
import { withCalmPace } from '@chaos-party/game-core';
import { createMessage, type SlotNumber } from '@chaos-party/protocol';
import { describe, expect, it } from 'vitest';
import { Harness } from './testHarness.ts';

function match(): Harness {
  const h = new Harness(
    { game: { seed: 7, rounds: 2, minigames: [], rules: withCalmPace() } },
    { useItems: false, reaction: 'brace' },
    7,
  );
  h.host();
  h.join(1);
  h.join(2);
  h.ready(1);
  h.ready(2);
  h.start();
  h.runUntil((x) => x.openPrompt('roll') !== null);
  return h;
}

function openRoll(h: Harness) {
  const open = h.openPrompt('roll');
  if (!open) throw new Error('kein offener Wurf');
  return open;
}

function shake(h: Harness, slot: SlotNumber, power: number): void {
  const controller = h.controllerOf(slot);
  h.send(controller.id, createMessage('shake', { slot, seq: ++controller.seq, power }));
}

const shakes = (h: Harness) =>
  h.hostInputs.flatMap(({ intent }) =>
    intent.type === 'shake' ? [[intent.slot, intent.power]] : [],
  );

describe('Würfel schütteln', () => {
  it('geht beim eigenen offenen Wurf an den Host, sonst still verloren', () => {
    const h = match();
    const { slot, prompt } = openRoll(h);
    const other: SlotNumber = slot === 1 ? 2 : 1;
    expect(h.contexts.get(slot)?.context.actions).toEqual(['choose', 'shake']);
    expect(h.contexts.get(other)?.context.actions).toEqual([]);

    shake(h, slot, 0.6);
    shake(h, other, 1);
    expect(shakes(h)).toEqual([[slot, 0.6]]);

    h.pause();
    shake(h, slot, 0.7);
    h.resume();
    h.choose(h.controllerOf(slot).id, slot, prompt.id, 'roll');
    shake(h, slot, 0.8);
    expect(shakes(h)).toHaveLength(1);
    expect(h.errors).toEqual([]);
  });

  it('ändert die gewürfelte Zahl nicht', () => {
    const roll = (power: number | null) => {
      const h = match();
      const { slot, prompt } = openRoll(h);
      if (power !== null) for (let i = 0; i < 20; i++) shake(h, slot, power);
      h.choose(h.controllerOf(slot).id, slot, prompt.id, 'roll');
      return h.events.find((e) => e.type === 'dice-rolled')?.faces;
    };
    expect(roll(1)).toEqual(roll(null));
    expect(roll(0.2)).toEqual(roll(null));
  });

  it('am Handy steht die Zahl erst, wenn die Figur losläuft', () => {
    const h = match();
    const { slot, prompt } = openRoll(h);
    h.choose(h.controllerOf(slot).id, slot, prompt.id, 'roll');
    const board = () => h.contexts.get(slot)?.context.board;
    expect(board()).toMatchObject({ gamePhase: 'move' });
    expect(board()?.rolled).toBeUndefined();
    h.runUntil((x) => x.events.some((e) => e.type === 'moved'));
    expect(board()?.rolled).toBe(h.events.find((e) => e.type === 'dice-rolled')?.total);
  });
});
