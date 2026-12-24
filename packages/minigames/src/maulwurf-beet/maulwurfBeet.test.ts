import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { BEET_RULES as R, BeetLogic, holeOf, type MoleKind } from './logic.ts';

const STEP = 1 / 60;
const game = () => new BeetLogic([1, 2, 3], createMinigameRng(4), 35_000);

/** Läuft, bis in Beet `slot` ein Maulwurf der Art `kind` sitzt, und zielt auf ihn. */
function aimAt(logic: BeetLogic, slot: 1 | 2 | 3, kind: MoleKind) {
  for (;;) {
    const bed = logic.bed(slot);
    const mole = bed?.moles.find((entry) => entry.kind === kind);
    if (bed && mole) {
      bed.aim = mole.hole;
      return mole;
    }
    if (logic.finished) throw new Error(`kein ${kind}`);
    logic.step(STEP);
  }
}

function wait(logic: BeetLogic, seconds: number) {
  const events = [];
  const until = logic.clock.time + seconds;
  while (logic.clock.time < until) events.push(...logic.step(STEP));
  return events;
}

describe('Maulwurf-Beet', () => {
  it('der Stick wählt das Loch, losgelassen die Mitte', () => {
    expect([holeOf(0.1, 0.2), holeOf(0, 1), holeOf(1, 0.3), holeOf(0, -1), holeOf(-1, 0)]).toEqual([
      0, 1, 2, 3, 4,
    ]);
  });

  it('wer nicht haut, verliert Radieschen, wer trifft, behält sie', () => {
    const logic = game();
    aimAt(logic, 1, 'normal');
    expect(logic.whack(1)).toMatchObject({ type: 'whack', slot: 1 });
    const events = wait(logic, 2.6);
    expect(events).toContainEqual(expect.objectContaining({ type: 'steal', slot: 2 }));
    expect(logic.board.get(2)).toBeLessThan(R.radishes);
  });

  it('ein Schlag ins Leere kostet Zeit', () => {
    const logic = game();
    expect(logic.whack(1)).toMatchObject({ type: 'miss' });
    wait(logic, R.swingS + 0.1);
    expect(logic.whack(1)).toBeNull();
    wait(logic, R.missS);
    expect(logic.whack(1)).not.toBeNull();
  });

  it('der Helm hält einen Schlag aus', () => {
    const logic = game();
    aimAt(logic, 1, 'helm');
    expect(logic.whack(1)).toMatchObject({ type: 'clonk' });
    wait(logic, R.swingS + 0.02);
    expect(logic.whack(1)).toMatchObject({ type: 'whack' });
  });

  it('Gold flieht zweimal ins Nachbarbeet, der dritte Treffer bringt die Beute', () => {
    const logic = game();
    while (!logic.beds.some((bed) => bed.moles.some((mole) => mole.kind === 'gold'))) {
      logic.step(STEP);
    }
    const start = logic.beds.findIndex((bed) => bed.moles.some((mole) => mole.kind === 'gold'));
    const order = [0, 1, 2].map((n) => logic.slots[(start + n) % 3] as 1 | 2 | 3);
    const kinds = order.map((slot) => {
      aimAt(logic, slot, 'gold');
      return logic.whack(slot)?.type;
    });
    expect(kinds).toEqual(['flee', 'flee', 'prize']);
    expect(logic.board.get(order[2] ?? 1)).toBeGreaterThan(logic.board.get(order[0] ?? 1));
  });
});
