import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { FUND_RULES as R, FundLogic, cellAt, colorOf, kindOf } from './logic.ts';

const STEP = 1 / 60;
const make = (seed = 3) => new FundLogic([1, 2], createMinigameRng(seed), 55_000);

function clerk(logic: FundLogic) {
  const found = logic.clerk(1);
  if (!found) throw new Error('Schalter fehlt');
  return found;
}
const point = (logic: FundLogic, cell: number) => {
  Object.assign(clerk(logic).hand, cellAt(cell));
};

describe('Fundbüro', () => {
  it('jedes Stück gibt es genau einmal, alle drei Hinweise lassen nur eines übrig', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const logic = make(seed);
      expect(new Set(logic.shelf.map((item) => `${kindOf(item)} ${colorOf(item)}`)).size).toBe(24);
      while (logic.ask(1)) {
        // Alles erfragen.
      }
      const fits = logic.shelf.filter((_, cell) => logic.matches(clerk(logic), cell));
      expect(fits).toEqual([clerk(logic).want]);
    }
  });

  it('je weniger du fragst, desto mehr gibt es', () => {
    for (const asked of [0, 1, 2]) {
      const logic = make();
      for (let n = 0; n < asked; n++) expect(logic.ask(1)?.type).toBe('ask');
      point(logic, logic.shelf.indexOf(clerk(logic).want));
      expect(logic.grab(1)).toMatchObject({ type: 'found', points: R.tips[asked] });
    }
  });

  it('das Falsche kostet, und die Kundschaft schmollt kurz', () => {
    const logic = make();
    logic.board.add(1, 10);
    const home = logic.shelf.indexOf(clerk(logic).want);
    point(logic, (home + 1) % logic.shelf.length);
    expect(logic.grab(1)?.type).toBe('wrong');
    expect(logic.grab(1)).toBeNull();
    expect(logic.board.get(1)).toBe(10 - R.wrong);
    while (logic.clock.time < R.sulkS) logic.step(STEP);
    point(logic, logic.shelf.indexOf(clerk(logic).want));
    expect(logic.grab(1)?.type).toBe('found');
  });

  it('beim Umräumen tauschen zwei Spalten, das Brett bleibt gleich', () => {
    const logic = make();
    const before = [...logic.shelf];
    while (!logic.swap) logic.step(STEP);
    const { a, b } = logic.swap;
    expect(a).not.toBe(b);
    for (const [cell, item] of before.entries()) {
      const column = cell % R.columns;
      const moved = column === a ? cell + b - a : column === b ? cell + a - b : cell;
      expect(logic.shelf[moved]).toBe(item);
    }
  });
});
