import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { RAUPEN_RULES as R, RaupenLogic, type Leaf } from './logic.ts';

const STEP = 1 / 60;
const LAG = 0.05;

const game = () => new RaupenLogic([1, 2], createMinigameRng(2), 45_000);

function until(logic: RaupenLogic, at: number) {
  const events = [];
  while (logic.clock.time < at && !logic.finished) events.push(...logic.step(STEP));
  return events;
}

/** Nächstes angesagtes Blatt, das noch kommt. */
function nextLeaf(logic: RaupenLogic): Leaf {
  for (;;) {
    const leaf = logic.leaves.find((entry) => entry.at > logic.clock.time);
    if (leaf) return leaf;
    logic.step(STEP);
  }
}

describe('Raupen-Metronom', () => {
  it('sagt jedes Blatt einen Schlag vorher an; der richtige Tritt klettert', () => {
    const logic = game();
    const leaf = nextLeaf(logic);
    expect(leaf.at - logic.clock.time).toBeGreaterThan(R.fastS * 0.9);
    until(logic, leaf.at + LAG);
    expect(logic.press(1, leaf.side)).toMatchObject({ type: 'climb', grade: 'perfect' });
    expect(logic.board.get(1)).toBe(R.climb.perfect);
  });

  it('die falsche Seite rutscht und gibt Schluckauf', () => {
    const logic = game();
    logic.board.set(1, 10);
    const leaf = nextLeaf(logic);
    until(logic, leaf.at + LAG);
    expect(logic.press(1, leaf.side === 'a' ? 'b' : 'a')).toEqual({ type: 'slip', slot: 1 });
    expect(logic.board.get(1)).toBe(10 - R.slip);
    expect(logic.press(1, leaf.side)).toBeNull();
  });

  it('ein Tautropfen holt Rückstand auf', () => {
    const logic = game();
    let leaf = nextLeaf(logic);
    while (!leaf.dew) {
      until(logic, leaf.at + STEP);
      leaf = nextLeaf(logic);
    }
    logic.board.set(1, 50);
    logic.board.set(2, 10);
    until(logic, leaf.at + LAG);
    logic.press(1, leaf.side);
    logic.press(2, leaf.side);
    expect(logic.board.get(1)).toBe(50 + R.climb.perfect + R.dew.points);
    expect(logic.board.get(2)).toBeGreaterThan(10 + R.climb.perfect + R.dew.points + 10);
  });

  it('wird es Nacht, bleibt die Ansage; oben endet das Rennen', () => {
    const logic = game();
    const events = until(logic, 45 * R.nightFrom + 0.1);
    expect(events).toContainEqual({ type: 'night' });
    expect(logic.night).toBe(true);
    logic.board.set(1, R.top - 1);
    const leaf = nextLeaf(logic);
    until(logic, leaf.at + LAG);
    expect(logic.press(1, leaf.side)).toEqual({ type: 'top', slot: 1 });
    expect(logic.finished).toBe(true);
    expect(logic.winner).toBe(1);
  });
});
