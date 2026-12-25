import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { BILD_RULES as R, BildLogic } from './logic.ts';

const STEP = 1 / 60;
const make = (seed = 5) => new BildLogic([1, 2], createMinigameRng(seed), 55_000);

function until(logic: BildLogic, phase: string): void {
  while (logic.rounds.phase === phase && !logic.finished) logic.step(STEP);
  while (logic.rounds.phase !== phase && !logic.finished) logic.step(STEP);
}
/** Stempelt genau die Dinge, für die `want` ja sagt. */
function stamp(logic: BildLogic, slot: 1 | 2, want: (n: number) => boolean): void {
  const seeker = logic.seeker(slot);
  for (let n = 0; n < 40 && seeker && seeker.stamps > 0; n++) {
    if (want(seeker.at)) logic.stamp(slot);
    else logic.next(slot);
  }
}

describe('Fehlerbild', () => {
  it('jedes Bild hat so viele Unterschiede wie Stempel, kein Ding kommt doppelt vor', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const logic = make(seed);
      for (const plan of R.pictures) {
        until(logic, 'fragen');
        expect(logic.items).toHaveLength(plan.items);
        expect(new Set(logic.items.map(({ motif }) => motif)).size).toBe(plan.items);
        expect(logic.changes).toBe(plan.changes);
        expect(logic.seeker(1)?.stamps).toBe(plan.changes);
      }
    }
  });

  it('Fehler zählen, falsche Stempel kosten, alle Fehler geben etwas extra', () => {
    const logic = make();
    until(logic, 'fragen');
    stamp(logic, 1, (n) => logic.items[n]?.change !== null);
    stamp(logic, 2, (n) => logic.items[n]?.change === null);
    until(logic, 'loesen');
    // Punkte kommen erst Fehler für Fehler dazu.
    expect(logic.board.get(1)).toBe(0);
    until(logic, 'zeigen');
    expect(logic.board.get(1)).toBe(2 * R.right + R.all);
    expect(logic.board.get(2)).toBe(0);
    expect(logic.shown).toHaveLength(0);
  });

  it('die Lupe überspringt, was schon gestempelt ist, und ohne Stempel ruht sie', () => {
    const logic = make();
    until(logic, 'fragen');
    const seeker = logic.seeker(1);
    const first = seeker?.at;
    logic.stamp(1);
    for (let n = 0; n < logic.items.length * 2; n++) {
      expect(seeker?.at).not.toBe(first);
      logic.next(1);
    }
    logic.stamp(1);
    expect(logic.stamp(1)).toBeNull();
    expect(logic.next(1)).toBeNull();
  });
});
