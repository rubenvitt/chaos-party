import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { KARTEN_RULES as R, KartenLogic, type KartenEvent } from './logic.ts';

const STEP = 1 / 60;

function game() {
  const logic = new KartenLogic([1, 2], createMinigameRng(2), 50_000);
  const [me, other] = logic.tables;
  if (!me || !other) throw new Error('Tisch fehlt');
  return { logic, me, other };
}
function run(logic: KartenLogic, seconds: number): KartenEvent[] {
  return Array.from({ length: Math.round(seconds / STEP) }, () => logic.step(STEP)).flat();
}
/** Rechnet weiter, bis die Hand von Platz 1 so zittert wie verlangt. */
function until(logic: KartenLogic, test: (tremor: number) => boolean): void {
  const me = logic.table(1);
  if (!me) throw new Error('Tisch fehlt');
  for (let n = 0; n < 900; n++) {
    if (logic.clock.time >= me.readyAt && test(logic.tremor(me))) return;
    logic.step(STEP);
  }
  throw new Error('Hand wird nie so');
}
const calm = (tremor: number) => tremor < 0.08;

describe('Kartenhaus', () => {
  it('ruhig gelegt wackelt nichts, zittrig fast alles', () => {
    const { logic, me } = game();
    until(logic, calm);
    expect(logic.place(1)).toEqual({ type: 'place', slot: 1 });
    expect(me.wobble).toBeLessThan(0.05);
    expect(logic.place(1)).toBeNull();
    until(logic, (tremor) => tremor > 0.9);
    expect(logic.place(1)).toEqual({ type: 'crash', slot: 1, lost: 1 });
    expect(logic.board.get(1)).toBe(0);
  });

  it('ein fertiges Stockwerk ist sicher, das nächste zählt mehr', () => {
    const { logic, me } = game();
    me.tents = R.floors[0] - 1;
    until(logic, calm);
    expect(logic.place(1)?.type).toBe('floor');
    const safe = logic.board.get(1);
    until(logic, calm);
    logic.place(1);
    expect(logic.board.get(1)).toBe(safe + 2);
    until(logic, (tremor) => tremor > 0.9);
    logic.place(1);
    expect(me.floor).toBe(1);
    expect(logic.board.get(1)).toBe(safe);
  });

  it('der Nieser kommt mit Anlauf und trifft die anderen am stärksten', () => {
    const { logic, me, other } = game();
    expect(logic.sneeze(1)).toBeNull();
    run(logic, R.sneezeFromS + 0.05);
    expect(logic.sneeze(1)).toEqual({ type: 'charge', slot: 1 });
    expect(logic.place(1)).toBeNull();
    expect(run(logic, R.chargeS - 0.1)).toEqual([]);
    expect(run(logic, 0.15)).toContainEqual({ type: 'sneeze', slot: 1 });
    expect(other.wobble).toBeGreaterThan(2 * me.wobble);
    expect(logic.canSneeze(me)).toBe(false);
  });

  it('beim Niesen fliegt weg, was gerade erst gelegt wurde', () => {
    const { logic, other } = game();
    run(logic, R.sneezeFromS + 0.05);
    logic.sneeze(1);
    run(logic, R.chargeS - 0.05);
    Object.assign(other, { tents: 2, lastAt: logic.clock.time });
    expect(run(logic, 0.15)).toContainEqual({ type: 'crash', slot: 2, lost: 1 });
    expect(other.tents).toBe(1);
  });
});
