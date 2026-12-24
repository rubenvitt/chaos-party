import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { KREISEL_RULES as R, KreiselLogic, type KreiselEvent } from './logic.ts';

const STEP = 1 / 60;
const game = (slots: readonly Slot[] = [1, 2]) =>
  new KreiselLogic(slots, createMinigameRng(2), 48_000);

function run(logic: KreiselLogic, seconds: number, speeds: Partial<Record<Slot, number>> = {}) {
  const events: KreiselEvent[] = [];
  const until = logic.clock.time + seconds;
  while (logic.clock.time < until - 1e-9) {
    for (const [slot, speed] of Object.entries(speeds)) {
      const angle = logic.clock.time * speed * Math.PI * 2;
      logic.move(Number(slot) as Slot, Math.sin(angle), Math.cos(angle));
    }
    events.push(...logic.step(STEP));
  }
  return events;
}
function get(logic: KreiselLogic, slot: Slot) {
  const top = logic.top(slot);
  if (!top) throw new Error('Platz fehlt');
  return top;
}
/** Kampf mit zwei Kreiseln auf der x-Achse, einander zugewandt. */
function duel(spinA: number, spinB: number, vxA: number, vxB: number) {
  const logic = game();
  run(logic, R.windS + 0.02);
  const [a, b] = [get(logic, 1), get(logic, 2)];
  Object.assign(a, { x: -0.7, z: 0, vx: vxA, vz: 0, spin: spinA });
  Object.assign(b, { x: 0.7, z: 0, vx: vxB, vz: 0, spin: spinB });
  return { logic, a, b };
}

describe('Kreisel-Kampf', () => {
  it('bis zum Strich gibt Kurbeln Schwung, darüber klemmt die Schnur', () => {
    const logic = game();
    run(logic, R.windS - 0.1, { 1: 1.5, 2: 3 });
    expect(get(logic, 1).spin).toBeGreaterThan(0.85);
    expect(get(logic, 2).wound).toBeGreaterThan(1.5);
    expect(get(logic, 2).spin).toBeLessThan(0.5);
  });

  it('zurückkurbeln wickelt die Schnur wieder ab', () => {
    const logic = game();
    run(logic, 2.6, { 1: 3 });
    const over = get(logic, 1).wound;
    expect(over).toBeGreaterThan(1.05);
    run(logic, 0.5, { 1: -3 });
    expect(get(logic, 1).wound).toBeLessThan(over);
  });

  it('beim Rammen verliert der schwächere Kreisel mehr Schwung', () => {
    const { logic, a, b } = duel(1, 0.5, 4, -4);
    const hits = run(logic, 0.2).filter(({ type }) => type === 'hit');
    expect(hits).toHaveLength(1);
    expect(0.5 - b.spin).toBeGreaterThan((1 - a.spin) * 1.4);
  });

  it('wer Anlauf nimmt, bekommt den Treffer', () => {
    const { logic } = duel(0.8, 0.8, 5, 0);
    expect(run(logic, 0.2)).toContainEqual(expect.objectContaining({ type: 'hit', slot: 1 }));
    expect(logic.board.get(1)).toBe(R.hitPoints);
  });

  it('der letzte Kreisel holt den Rundensieg, danach stehen alle wieder', () => {
    const { logic, a, b } = duel(1, R.fallAt / 2, 0, 0);
    const events = run(logic, 0.1);
    expect(events.map(({ type }) => type)).toEqual(['fall', 'round']);
    expect([a.fallen, b.fallen]).toEqual([false, true]);
    expect(logic.board.get(1)).toBe(R.place[0]);
    expect(logic.board.get(2)).toBe(R.place[1]);
    run(logic, R.pauseS + 0.1);
    expect(logic.round).toBe(2);
    expect(logic.tops.every(({ out, fallen }) => !out && !fallen)).toBe(true);
  });
});
