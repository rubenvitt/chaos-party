import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { TEIG_RULES as R, TeigLogic } from './logic.ts';

const STEP = 1 / 60;
const make = (seed = 3) => new TeigLogic([1, 2], createMinigameRng(seed), 45_000);

function tosser(logic: TeigLogic) {
  const found = logic.tosser(1);
  if (!found) throw new Error('Platz fehlt');
  return found;
}
/** Wirft, dreht `spins` Mal und fängt gleich nach dem Setzen der Größe. */
function catchAt(logic: TeigLogic, size: number) {
  logic.toss(1);
  logic.step(STEP);
  tosser(logic).size = size;
  return logic.toss(1);
}

describe('Pizzateig-Wirbel', () => {
  it('zwischen den Ringen zahlt die Kundin, genau in der Mitte doppelt', () => {
    const logic = make();
    const { want } = tosser(logic);
    expect(catchAt(logic, want)?.type).toBe('perfect');
    expect(logic.board.get(1)).toBe(logic.price(want) * R.perfect);
    const other = make();
    expect(catchAt(other, want + R.ring * 0.8)?.type).toBe('fit');
    expect(other.board.get(1)).toBe(other.price(want));
  });

  it('zu klein geht noch einmal hoch, zu groß reißt', () => {
    const logic = make();
    const { want } = tosser(logic);
    expect(catchAt(logic, want - R.ring * 1.5)?.type).toBe('small');
    expect(tosser(logic).size).toBeCloseTo(want - R.ring * 1.5);
    expect(catchAt(logic, want + R.ring * 1.5)?.type).toBe('tear');
    expect(logic.board.get(1)).toBe(0);
    expect(logic.toss(1)).toBeNull();
  });

  it('in der Luft wächst er, mit mehr Schwung viel schneller', () => {
    const grown = [1, 3].map((spins) => {
      const logic = make();
      tosser(logic).want = 1.7;
      logic.toss(1);
      for (let n = 0; n < spins; n++) logic.spin(1);
      for (let n = 0; n < 60; n++) logic.step(STEP);
      return tosser(logic).size - R.start;
    });
    expect(grown[1]).toBeGreaterThan((grown[0] ?? 0) * 6);
  });

  it('wer zu wild dreht, macht ein Loch', () => {
    const logic = make();
    logic.toss(1);
    const seen = [1, 2, 3, 4, 5].map(() => logic.spin(1)?.type);
    expect(seen).toEqual(['spin', 'spin', 'spin', 'spin', 'tear']);
  });

  it('große Teige zahlen besser', () => {
    const logic = make();
    expect(logic.price(R.wants[1])).toBeGreaterThan(logic.price(R.wants[0]));
  });
});
