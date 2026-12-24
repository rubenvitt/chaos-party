import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { BURG_RULES as R, BurgLogic } from './logic.ts';

const STEP = 1 / 60;

function game(count: 2 | 4 = 2) {
  const slots = ([1, 2, 3, 4] as const).slice(0, count);
  const logic = new BurgLogic(slots, createMinigameRng(6), 45_000);
  const [who, other] = logic.hoppers;
  if (!who || !other) throw new Error('Spieler fehlen');
  return { logic, who, other };
}

function run(logic: BurgLogic, seconds: number) {
  const events = [];
  for (let i = 0; i < seconds * 60; i++) events.push(...logic.step(STEP));
  return events;
}

/** Beide an feste Stellen auf der x-Achse, `other` steht am Boden. */
function place(logic: BurgLogic, x: number, otherX: number) {
  const [who, other] = logic.hoppers;
  if (who) Object.assign(who, { x, z: 0 });
  if (other) Object.assign(other, { x: otherX, z: 0, hopAt: 9 });
}

describe('Hüpfburg-Hoppla', () => {
  it('ein Plumps wirft hoch und weg, wer daneben am Boden ist', () => {
    const { logic, who, other } = game();
    logic.stars.length = 0;
    place(logic, 0, 1.2);
    who.plumpAt = 0.01;
    const events = run(logic, 0.05);
    expect(events).toContainEqual({ type: 'slam', who, launched: [other] });
    expect(other.apex).toBe(R.launch.apex);
    expect(other.vx).toBeGreaterThan(0);
  });

  it('wer gerade hoch in der Luft ist, spürt nichts; daneben geplumpst liegt man platt', () => {
    const { logic, who, other } = game();
    place(logic, 0, 1.2);
    Object.assign(other, { hopAt: -0.3, airS: 0.6, apex: 2 });
    who.plumpAt = 0.01;
    expect(run(logic, 0.05)).toContainEqual({ type: 'slam', who, launched: [] });
    expect(who.flatUntil).toBeGreaterThan(1);
  });

  it('gleichzeitiger Plumps wirft beide doppelt hoch', () => {
    const { logic, who, other } = game();
    place(logic, 0, 1.2);
    who.plumpAt = other.plumpAt = 0.01;
    const events = run(logic, 0.05);
    expect(events.some((event) => event.type === 'double')).toBe(true);
    expect([who.apex, other.apex]).toEqual([R.double.apex, R.double.apex]);
  });

  it('den Stern bekommt, wer fliegt; wer geworfen hat, verdient mit', () => {
    const { logic, who } = game();
    logic.stars.splice(0, 9, { id: 900, x: 1, z: 0, bornAt: 0 });
    place(logic, 1, -3);
    Object.assign(who, { hopAt: -0.6, ...R.launch, pushedBy: 2, pushedAt: 0 });
    logic.step(STEP);
    expect([logic.board.get(1), logic.board.get(2)]).toEqual([R.starPoints, R.assistPoints]);
  });

  it('daneben landen kostet, der Werfer kassiert, 15 Punkte beenden die Partie', () => {
    const { logic, who } = game();
    logic.stars.length = 0;
    logic.board.set(1, 5);
    logic.board.set(2, R.goal - R.outPoints);
    place(logic, R.radius + 1, 0);
    Object.assign(who, { hopAt: -1, airS: 0.9, pushedBy: 2, pushedAt: 0 });
    expect(logic.step(STEP)).toContainEqual({ type: 'fall', who });
    expect(logic.board.get(1)).toBe(5 - R.fallPoints);
    expect(logic.finished).toBe(true);
  });
});
