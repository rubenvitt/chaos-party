import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { GHOST_RULES as R, GhostLogic, type Seeker } from './logic.ts';

const STEP = 1 / 60;
const make = () => new GhostLogic([1, 2, 3, 4], createMinigameRng(3), 45_000, 1);
function first(logic: GhostLogic): Seeker {
  const [who] = logic.seekers;
  if (!who) throw new Error('Lampe erwartet');
  return who;
}
function run(logic: GhostLogic, seconds: number) {
  return Array.from({ length: Math.round(seconds * 60) }, () => logic.step(STEP)).flat();
}
/** Geist in der Mitte, alle Lampen am Rand mit dem Rücken zu ihm. */
function stage(logic: GhostLogic): void {
  Object.assign(logic.ghost, { x: 0, z: 0, shownUntil: 0 });
  logic.seekers.forEach((who, i) =>
    Object.assign(who, { x: -1.6 + i * 1.6, z: -4.8, heading: Math.PI }),
  );
}

describe('Geist im Schrank', () => {
  it('der Geist ist unsichtbar, nur der kalte Hauch verrät ihn', () => {
    const logic = make();
    stage(logic);
    const events = run(logic, R.puffS * 2);
    expect(logic.isVisible).toBe(false);
    expect(events.filter(({ type }) => type === 'puff').length).toBeGreaterThanOrEqual(2);
  });

  it('genug Licht vertreibt ihn und zählt für die nächste Lampe', () => {
    const logic = make();
    stage(logic);
    const who = first(logic);
    Object.assign(who, { x: 0, z: -2.4, heading: 0 });
    run(logic, R.glow[2] - 0.2);
    expect(logic.isVisible).toBe(true);
    expect(logic.board.get(who.slot)).toBe(0);
    run(logic, 0.4);
    expect(logic.isAway).toBe(true);
    expect(logic.board.get(who.slot)).toBe(R.caught[2]);
  });

  it('das Buh lässt Lampen fallen und zeigt dafür den Geist', () => {
    const logic = make();
    run(logic, 1.6);
    stage(logic);
    const who = first(logic);
    Object.assign(who, { x: 0, z: -1.4 });
    logic.press(1);
    logic.step(STEP);
    expect(logic.isVisible).toBe(true);
    expect(logic.lampOn(who)).toBe(false);
    expect(logic.sides).toEqual([R.scared[2], 0]);
  });
});
