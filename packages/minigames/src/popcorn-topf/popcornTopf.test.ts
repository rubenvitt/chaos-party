import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { POPCORN_RULES as R, PopcornLogic, type KernelKind } from './logic.ts';

const STEP = 1 / 60;

/** Topf, aus dem nur die angegebenen Körner kommen, alle 0,5 s eins ab 1 s. */
function game(...kinds: KernelKind[]) {
  const logic = new PopcornLogic([1], createMinigameRng(1), 35_000);
  logic.step(STEP);
  while (logic.kernels.length === 0) logic.step(STEP);
  const now = logic.clock.time;
  logic.kernels = kinds.map((kind, index) => {
    const landAt = now + 1 + index * 0.5;
    return { id: 100 + index, slot: 1, kind, popAt: now, landAt };
  });
  const at = (index: number, shift = 0) => now + 1 + index * 0.5 + shift;
  return { logic, at };
}
function until(logic: PopcornLogic, at: number) {
  const events = [];
  while (logic.clock.time < at) events.push(...logic.step(STEP));
  return events.filter((event) => event.type !== 'pop');
}

describe('Popcorn-Topf', () => {
  it('erst das Schließen bringt den Inhalt in Sicherheit', () => {
    const { logic, at } = game('gut', 'gold');
    logic.open(1);
    until(logic, at(1, 0.1));
    expect(logic.board.get(1)).toBe(0);
    expect(logic.close(1)).toEqual({ type: 'bank', slot: 1, amount: 1 + R.gold });
    expect(logic.board.get(1)).toBe(1 + R.gold);
  });

  it('Kohle im offenen Korb verdirbt alles, der geschlossene lässt sie abprallen', () => {
    const { logic, at } = game('gut', 'kohle');
    logic.open(1);
    expect(until(logic, at(1, 0.3))).toContainEqual({ type: 'smoke', slot: 1 });
    expect(logic.close(1)).toBeNull();
    const careful = game('gut', 'kohle');
    careful.logic.open(1);
    until(careful.logic, careful.at(0, 0.2));
    careful.logic.close(1);
    expect(until(careful.logic, careful.at(1, 0.3))).toContainEqual({
      type: 'bounce',
      slot: 1,
      kind: 'kohle',
    });
    expect(careful.logic.board.get(1)).toBe(1);
  });

  it('knapp zu spät geschlossen rettet den Korb noch', () => {
    const { logic, at } = game('gut', 'kohle');
    logic.open(1);
    until(logic, at(1, 0.08));
    logic.close(1);
    expect(logic.board.get(1)).toBe(1);
    expect(until(logic, at(1, 0.4))).not.toContainEqual({ type: 'smoke', slot: 1 });
  });

  it('ab sechs Stück gibt es extra', () => {
    const { logic, at } = game('gut', 'gut', 'gut', 'gold');
    logic.open(1);
    until(logic, at(3, 0.1));
    expect(logic.close(1)).toMatchObject({ amount: 6 + R.bonus });
  });
});
