import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { IGEL_RULES as R, IgelLogic, type Hedgehog } from './logic.ts';

const STEP = 1 / 60;

function game(count: 2 | 4 = 2) {
  const slots = ([1, 2, 3, 4] as const).slice(0, count);
  const logic = new IgelLogic(slots, createMinigameRng(6), 35_000);
  const [who, other] = logic.tumblers;
  if (!who || !other) throw new Error('Spieler fehlen');
  return { logic, who, other };
}

const hedgehog = (id: number, x: number, z: number, apple = true): Hedgehog => {
  return { id, x, z, dir: 1, speed: 0, bornAt: 0, apple };
};

/** Nur die eigenen Igel, keine neuen. */
function quiet(logic: IgelLogic, ...list: Hedgehog[]) {
  logic.hedgehogs.splice(0, Infinity, ...list);
}

describe('Igel-Kreuzung', () => {
  it('eine Rolle stibitzt Äpfel, jeder weitere zählt mehr', () => {
    const { logic, who } = game();
    const [x, z] = [who.x, who.z];
    logic.setStick(1, 1, 0);
    expect(logic.roll(1)).toEqual({ type: 'roll' });
    const points: number[] = [];
    for (let i = 0; i < 40; i++) {
      quiet(
        logic,
        ...[1.5, 3, 4.5]
          .map((off, n) => hedgehog(900 + n, x + off, z, points.length <= n))
          .filter((h) => h.apple),
      );
      for (const event of logic.step(STEP)) if (event.type === 'apple') points.push(event.points);
    }
    expect(points).toEqual([1, 2, 3]);
    expect(logic.board.get(1)).toBe(6);
  });

  it('zu Fuß piekst jeder Igel, danach gibt es Schonzeit', () => {
    const { logic, who } = game();
    logic.board.set(1, 5);
    who.safeUntil = 0;
    let pricks = 0;
    for (let i = 0; i < 60; i++) {
      quiet(logic, hedgehog(900, who.x, who.z));
      pricks += logic.step(STEP).filter((event) => event.type === 'prick').length;
    }
    expect(pricks).toBe(1);
    expect(logic.board.get(1)).toBe(5 - R.prickPoints);
  });

  it('nach der Rolle ist man kurz schwindelig und muss warten', () => {
    const { logic, who } = game();
    logic.roll(1);
    while (logic.isRolling(who)) logic.step(STEP);
    const { x } = who;
    logic.setStick(1, 1, 0);
    logic.step(STEP);
    expect(who.x).toBe(x);
    expect(logic.roll(1)).toBeNull();
  });

  it('rollend prallt man am Rand ab und bleibt im Feld', () => {
    const { logic, who } = game();
    Object.assign(who, { x: R.halfX - 0.1, z: 0 });
    logic.setStick(1, 1, 0);
    logic.roll(1);
    for (let i = 0; i < 30; i++) logic.step(STEP);
    expect(who.x).toBeLessThan(R.halfX - 1);
  });
});
