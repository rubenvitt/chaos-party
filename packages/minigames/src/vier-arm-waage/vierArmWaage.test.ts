import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { panKg, WAAGE_RULES as R, WaageLogic, type Load, type WaageEvent } from './logic.ts';

const STEP = 1 / 60;
let serial = 500;
const load = (kg: number): Load => ({ id: serial++, kg, x: 0, z: 0 });

function game() {
  const logic = new WaageLogic([1, 2, 3, 4], createMinigameRng(6), 50_000);
  logic.loads = [];
  const [first, second, third] = logic.pans;
  const me = logic.carrier(1);
  if (!first || !second || !third || !me) throw new Error('Schale fehlt');
  return { logic, first, second, third, me };
}
function run(logic: WaageLogic, seconds: number): WaageEvent[] {
  return Array.from({ length: Math.round(seconds / STEP) }, () => logic.step(STEP)).flat();
}

describe('Vier-Arm-Waage', () => {
  it('die tiefste Schale bringt volle Punkte, die zweite halbe, der Rest nichts', () => {
    const { logic, first, second, third } = game();
    first.loads = [load(3)];
    second.loads = [load(2)];
    third.loads = [load(1)];
    expect(run(logic, 4.1)).toContainEqual({ type: 'lead', pan: first });
    expect([1, 2, 3, 4].map((slot) => logic.board.get(slot as 1))).toEqual([4, 2, 0, 0]);
  });

  it('ein Gewicht wird im Laufen aufgehoben und liegt nach A in der nahen Schale', () => {
    const { logic, first, me } = game();
    logic.loads = [{ ...load(2), x: me.x, z: me.z }];
    expect(run(logic, STEP)).toContainEqual({ type: 'grab', slot: 1 });
    Object.assign(me, { x: 0, z: -5.5 });
    expect(logic.put(1)).toBeNull();
    Object.assign(me, { x: first.x, z: first.z });
    expect(logic.put(1)).toMatchObject({ type: 'put', slot: 1, kg: 2 });
    expect(panKg(first)).toBe(2);
    expect(me.carries).toBeNull();
  });

  it('zu schwer beladen rutscht alles herunter und kostet Punkte', () => {
    const { logic, first, me } = game();
    first.loads = [load(3), load(3)];
    run(logic, 8);
    const before = logic.board.get(1);
    Object.assign(me, { x: first.x, z: first.z, carries: load(3) });
    logic.put(1);
    expect(first.dumpAt).not.toBeNull();
    expect(run(logic, R.warnS + 0.1)).toContainEqual({ type: 'dump', pan: first });
    expect(first.loads).toEqual([]);
    expect(logic.board.get(1)).toBeLessThan(before);
  });

  it('ein Gegengewicht rettet die Schale', () => {
    const { logic, first, second, third, me } = game();
    first.loads = [load(3), load(3)];
    Object.assign(me, { x: first.x, z: first.z, carries: load(2) });
    logic.put(1);
    run(logic, 0.5);
    second.loads = [load(3)];
    third.loads = [load(3)];
    run(logic, R.warnS);
    expect(panKg(first)).toBe(8);
    expect(first.dumpAt).toBeNull();
  });
});
