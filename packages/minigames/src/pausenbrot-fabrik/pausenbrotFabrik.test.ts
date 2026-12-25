import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { BROT_RULES as R, BrotLogic, CRATES } from './logic.ts';

const STEP = 1 / 60;
const make = (seed = 3) => new BrotLogic([1, 2], createMinigameRng(seed), 55_000);

/** Slot 1 mit Ware in der Hand, Blick auf den Tresen von `at`, genau davor. */
function aim(logic: BrotLogic, at: 1 | 2, kind: number): void {
  const [cook, counter] = [logic.cook(1), logic.counter(at)];
  if (!cook || !counter) throw new Error('Platz fehlt');
  const heading = Math.atan2(counter.x, counter.z);
  Object.assign(cook, { x: counter.x * 0.5, z: counter.z * 0.5, heading, held: kind });
}
function fly(logic: BrotLogic): string[] {
  const types: string[] = [];
  while (logic.air.length > 0) types.push(...logic.step(STEP).map(({ type }) => type));
  return types;
}
const other = (kind: number) => (kind + 1) % CRATES.length;

describe('Pausenbrot-Fabrik', () => {
  it('Geworfenes fliegt geradeaus und legt die nächste Lage', () => {
    const logic = make();
    const next = logic.counter(1)?.desk.open[0] ?? 0;
    aim(logic, 1, next);
    expect(logic.toss(1)?.type).toBe('throw');
    expect(fly(logic)).toContain('layer');
    expect(logic.board.get(1)).toBe(R.layer);
  });

  it('das Falsche auf einem fremden Brot schubst dort die oberste Lage herunter', () => {
    const logic = make();
    const desk = logic.counter(2)?.desk;
    logic.board.add(2, 10);
    desk?.serve(desk.open[0] ?? 0);
    aim(logic, 2, other(desk?.open[0] ?? 0));
    logic.toss(1);
    expect(fly(logic)).toContain('slip');
    expect(desk?.done.filter(Boolean)).toHaveLength(0);
    expect(logic.board.get(2)).toBe(10 - R.slip);
    expect(logic.board.get(1)).toBe(0);
  });

  it('am eigenen Tresen bleibt Falsches in der Hand', () => {
    const logic = make();
    const [cook, counter] = [logic.cook(1), logic.counter(1)];
    if (!cook || !counter) throw new Error('Platz fehlt');
    const wrong = CRATES.find(({ kind }) => !counter.desk.open.includes(kind))?.kind ?? null;
    Object.assign(cook, { x: counter.x, z: counter.z, held: wrong });
    logic.step(STEP);
    expect(cook.held).toBe(wrong);
  });

  it('Kisten leeren sich und füllen sich nach', () => {
    const logic = make();
    const [crate, me] = [CRATES[0], logic.cook(1)];
    if (!crate || !me) throw new Error('Kiste fehlt');
    Object.assign(me, { x: crate.x, z: crate.z });
    for (let n = 0; n < R.stock; n++) {
      expect(logic.take(1)?.type).toBe('take');
      me.held = null;
    }
    expect(logic.take(1)).toBeNull();
    while (logic.clock.time < R.refillS + 0.1) logic.step(STEP);
    expect(logic.stock[0]).toBeGreaterThanOrEqual(0);
    // Der kurz zu frühe Griff verfällt, nachgefüllt wird trotzdem.
    expect(logic.take(1)?.type).toBe('take');
  });

  it('das Goldbrot bringt den Aufschlag', () => {
    const logic = make();
    const counter = logic.counter(1);
    if (!counter) throw new Error('Tresen fehlt');
    counter.gold = true;
    const wants = [...counter.desk.wants];
    for (const kind of wants) {
      aim(logic, 1, kind);
      logic.toss(1);
      fly(logic);
    }
    expect(logic.board.get(1)).toBe(wants.length * R.layer + R.finish + R.goldExtra);
  });
});
