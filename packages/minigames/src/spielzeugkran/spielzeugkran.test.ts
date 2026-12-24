import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { KRAN_RULES as R, KranLogic, type Crate, type KranEvent } from './logic.ts';

const STEP = 1 / 60;

function game() {
  const logic = new KranLogic([1, 2], createMinigameRng(1), 55_000);
  const [me, other] = logic.cranes;
  if (!me || !other) throw new Error('Kran fehlt');
  return { logic, me, other };
}
function run(logic: KranLogic, seconds: number): KranEvent[] {
  return Array.from({ length: Math.round(seconds / STEP) }, () => logic.step(STEP)).flat();
}
const crate = (id: number, slot: 1 | 2, layer: number, x: number, w = 1.1): Crate => {
  return { id, slot, layer, x, w, h: R.crateH, y: R.pallet.h + (layer - 1) * R.crateH };
};
function dropFrom(logic: KranLogic, x: number, w = 1.1): KranEvent[] {
  const crane = logic.crane(1);
  if (!crane) throw new Error('Kran fehlt');
  Object.assign(crane, { x, vx: 0, sway: 0, swayV: 0, load: w });
  logic.drop(1);
  return run(logic, 1);
}

describe('Spielzeugkran', () => {
  it('je höher die Kiste liegt, desto mehr zählt sie', () => {
    const { logic } = game();
    expect(dropFrom(logic, 0)).toMatchObject([{ type: 'land', crate: { layer: 1 } }]);
    expect(logic.board.get(1)).toBe(1);
    expect(dropFrom(logic, 0.1)).toMatchObject([{ type: 'land', crate: { layer: 2 } }]);
    expect(logic.board.get(1)).toBe(3);
  });

  it('beim Anfahren pendelt die Kiste nach hinten', () => {
    const { logic, me } = game();
    logic.setStick(1, 1);
    run(logic, 0.15);
    expect(me.vx).toBeGreaterThan(1);
    expect(me.sway).toBeLessThan(-0.05);
  });

  it('kippt es durch dich, verlierst nur du deine Kisten', () => {
    const { logic } = game();
    logic.tower.push(crate(91, 1, 1, 0), crate(92, 2, 2, 0.35), crate(93, 1, 3, 0.7));
    const events = dropFrom(logic, 1.15);
    const topple = events.find((event) => event.type === 'topple');
    expect(topple).toMatchObject({ slot: 1, side: 1 });
    expect(logic.board.get(2)).toBe(2);
    expect(logic.board.get(1)).toBeLessThanOrEqual(4);
    expect(logic.pending(2)).toBe(topple?.crates.some(({ id }) => id === 92) ? 0 : 2);
  });

  it('die oberste Kiste ruft den Laster, der alles sichert', () => {
    const { logic } = game();
    for (let n = 1; n < R.layers; n++) logic.tower.push(crate(90 + n, 2, n, 0));
    const events = dropFrom(logic, 0);
    expect(events.at(-1)).toMatchObject({ type: 'truck', slot: 1 });
    expect(logic.driving).toBe(true);
    expect(logic.drop(2)).toBeNull();
    expect(logic.height).toBe(0);
    expect(logic.board.get(1)).toBe(R.layers + R.bonus);
    expect(logic.board.get(2)).toBe(15);
  });

  it('daneben ist daneben', () => {
    const { logic } = game();
    expect(dropFrom(logic, 4)).toMatchObject([{ type: 'miss', slot: 1 }]);
    expect(logic.tower).toHaveLength(1);
  });
});
