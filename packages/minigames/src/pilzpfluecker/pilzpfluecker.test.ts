import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { PILZ_RULES as R, PilzLogic, type Mushroom } from './logic.ts';

const STEP = 1 / 60;

function game() {
  const logic = new PilzLogic([1, 2], createMinigameRng(2), 35_000);
  const [who, other] = logic.pickers;
  if (!who || !other) throw new Error('Spieler fehlen');
  Object.assign(who, { x: 0, z: 0 });
  Object.assign(other, { x: 6, z: 3 });
  const plant = (options: Partial<Mushroom> = {}) => {
    const base = { id: 900 + logic.shrooms.length, x: 0.5, z: 0, toadstool: false, bornAt: 0 };
    const shroom = { ...base, burstAt: 99, lit: false, ...options };
    logic.shrooms.push(shroom);
    return shroom;
  };
  return { logic, who, other, plant };
}

function wait(logic: PilzLogic, seconds: number) {
  const events = [];
  for (let i = 0; i < seconds * 60; i++) events.push(...logic.step(STEP));
  return events;
}

describe('Pilzpflücker', () => {
  it('ein Pilz zählt 1, 3, 10 je Stufe', () => {
    const [small, medium] = R.growS;
    const ages = [0, small + 0.1, small + medium + 0.1];
    const points = ages.map((age) => {
      const { logic, plant } = game();
      plant({ bornAt: -age });
      logic.pick(1);
      return logic.board.get(1);
    });
    expect(points).toEqual([1, 3, 10]);
  });

  it('daneben greifen sperrt länger als ein Treffer', () => {
    const { logic, who, plant } = game();
    plant({ x: 4 });
    expect(logic.pick(1)).toEqual({ type: 'miss' });
    expect(who.busyUntil).toBe(R.missS);
    expect(logic.pick(1)).toBeNull();
    expect(R.missS).toBeGreaterThan(R.pickS);
  });

  it('überreife Pilze platzen von selbst, ohne Punkte', () => {
    const { logic, plant } = game();
    const shroom = plant({ burstAt: 0.05 });
    expect(wait(logic, 0.1)).toContainEqual({ type: 'burst', shroom });
    expect(logic.shrooms).not.toContain(shroom);
    expect(logic.board.get(1)).toBe(0);
  });

  it('Tritt gegen den Fliegenpilz: erst Lunte, dann niest, wer noch dasteht', () => {
    const { logic, who, other, plant } = game();
    // In der ersten Sekunde niest noch niemand.
    wait(logic, 1.1);
    logic.shrooms.length = 0;
    const shroom = plant({ toadstool: true });
    expect(logic.pick(1)).toEqual({ type: 'kick', shroom });
    expect(logic.board.get(1)).toBe(0);
    Object.assign(other, { x: 1, z: 0.8 });
    // Weglaufen, solange die Lunte brennt.
    who.busyUntil = 0;
    Object.assign(who, { x: -4, z: -3 });
    const events = wait(logic, R.fuseS + 0.1);
    expect(events).toContainEqual({ type: 'sneeze', who: other });
    expect(events).not.toContainEqual({ type: 'sneeze', who });
    expect(logic.shrooms).not.toContain(shroom);
    expect(logic.pick(2)).toBeNull();
  });

  it('dieselbe Wolke trifft nicht zweimal hintereinander', () => {
    const { logic, plant } = game();
    wait(logic, 1.1);
    logic.shrooms.length = 0;
    plant({ toadstool: true });
    logic.pick(1);
    const sneezes = wait(logic, R.fuseS + R.cloudS + 0.3).filter((e) => e.type === 'sneeze');
    expect(sneezes).toHaveLength(1);
  });
});
