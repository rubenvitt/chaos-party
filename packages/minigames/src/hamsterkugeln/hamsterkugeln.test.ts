import { createMinigameRng, type MinigameInput, type Slot } from '@chaos-party/minigame-sdk';
import { runMinigameHeadless } from '@chaos-party/minigame-sdk/testing';
import { describe, expect, it } from 'vitest';
import { Hamsterkugeln, hamsterkugeln } from './index.ts';
import { HAMSTER_RULES, HamsterLogic, type Ball } from './logic.ts';

const R = HAMSTER_RULES;
const STEP = 1 / 60;

function make(slots: readonly Slot[] = [1, 2]): { logic: HamsterLogic; blue: Ball; orange: Ball } {
  const logic = new HamsterLogic(slots, createMinigameRng(3), 45_000);
  const [blue, orange] = logic.balls;
  if (!blue || !orange) throw new Error('zu wenige Kugeln');
  return { logic, blue, orange };
}

describe('Hamsterkugeln', () => {
  it('sammelt Körner am Boden und die Nuss nur oben auf dem Podest', () => {
    const { logic, blue } = make();
    logic.grains.splice(0, Infinity, { id: 90, x: 3, z: 3, from: 0 });
    Object.assign(blue, { x: 3, z: 3 });
    expect(logic.step(STEP)).toContainEqual({ type: 'grain', slot: 1, at: { x: 3, z: 3 } });
    while (!logic.nut) logic.step(STEP);
    logic.grains.length = 0;
    const before = logic.board.get(1);
    Object.assign(blue, { x: 0, z: 0, y: R.radius });
    logic.step(STEP);
    expect(logic.board.get(1)).toBe(before);
    blue.y = R.radius + R.podium.height;
    expect(logic.step(STEP)[0]).toMatchObject({ type: 'nut', slot: 1 });
    expect(logic.board.get(1)).toBe(before + R.grain.golden);
    expect(logic.nut).toBe(false);
  });

  it('beim Zusammenstoß verliert der Langsamere Körner', () => {
    const { logic, blue, orange } = make();
    logic.grains.length = 0;
    logic.board.set(1, 5);
    logic.board.set(2, 5);
    Object.assign(blue, { x: -0.75, z: 4, was: { x: 4, z: 0 } });
    Object.assign(orange, { x: 0.75, z: 4, was: { x: 0, z: 0 } });
    const [crash] = logic.step(STEP);
    expect(crash).toMatchObject({ type: 'crash', loser: 2, by: 1, spilled: R.crash.spill });
    expect(logic.board.get(1)).toBe(5);
    expect(logic.board.get(2)).toBe(5 - R.crash.spill);
    expect(logic.grains.filter(({ lostBy }) => lostBy === 2)).toHaveLength(R.crash.spill);
    expect(logic.dizzy(orange)).toBe(true);
  });
});

describe('Hamsterkugeln – Havok', () => {
  it('eine Kugel rollt mit Anlauf über die Rampe aufs Podest', async () => {
    let game: Hamsterkugeln | null = null;
    let top = 0;
    await runMinigameHeadless(
      { ...hamsterkugeln, create: () => (game = new Hamsterkugeln()) },
      {
        players: 2,
        seed: 5,
        timeLimitMs: 9_000,
        script: (_ms, send) => {
          const me = game?.view()?.pawns[0];
          if (!me) return;
          top = Math.max(top, me.y);
          // Erst vor die rechte Rampe, dann hinauf.
          const goal = Math.abs(me.z) < 0.4 ? { x: 0, z: 0 } : { x: 4.6, z: 0 };
          const [dx, dz] = [goal.x - me.x - me.vx * 0.4, goal.z - me.z - me.vz * 0.4];
          const gap = Math.max(1, Math.hypot(dx, dz));
          const move: MinigameInput = { type: 'move', x: dx / gap, y: dz / gap };
          send(1, move);
        },
      },
    );
    expect(top).toBeGreaterThan(R.radius + R.podium.height * 0.7);
  });

  it('gleicher Seed, gleiche Eingaben: gleiche Bahn', async () => {
    const play = async () => {
      const path: number[] = [];
      let game: Hamsterkugeln | null = null;
      const run = await runMinigameHeadless(
        { ...hamsterkugeln, create: () => (game = new Hamsterkugeln()) },
        {
          players: 4,
          seed: 8,
          timeLimitMs: 6_000,
          script: (ms, send) => {
            for (const slot of [1, 2, 3, 4] as const) {
              const angle = ms / 700 + slot * 1.7;
              send(slot, { type: 'move', x: Math.cos(angle), y: Math.sin(angle) });
            }
            for (const { x, y, z } of game?.view()?.pawns ?? []) path.push(x, y, z);
          },
        },
      );
      return { path, places: run.outcome?.result.placements };
    };
    const first = await play();
    expect(first.path.length).toBeGreaterThan(1000);
    expect(await play()).toEqual(first);
  });
});
