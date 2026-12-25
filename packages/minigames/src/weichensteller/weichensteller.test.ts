import { createMinigameRng } from '@chaos-party/minigame-sdk';
import type { Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { RAIL_RULES as R, RailLogic } from './logic.ts';

const STEP = 1 / 60;
const make = (seed = 3) => new RailLogic([1, 2, 3, 4], createMinigameRng(seed), 45_000);

function run(logic: RailLogic, seconds: number) {
  return Array.from({ length: Math.round(seconds * 60) }, () => logic.step(STEP)).flat();
}

/** Ein Zug direkt vor der Weiche von `slot`, die Weiche steht offen. */
function arrive(logic: RailLogic, slot: Slot, owner: Slot | null) {
  const at = logic.junction(slot);
  if (!at) throw new Error('Weiche fehlt');
  logic.trains.splice(0, logic.trains.length, { id: 90, owner, x: at.x - 0.05 });
  if (!at.open) logic.press(slot);
  return { at, events: run(logic, 0.1) };
}

describe('Weichensteller', () => {
  it('der eigene Zug zählt für einen selbst und für alle', () => {
    const logic = make();
    const { at, events } = arrive(logic, 2, 2);
    expect(events.map(({ type }) => type)).toEqual(['own']);
    expect([logic.board.get(2), logic.shared, at.open]).toEqual([R.own, 1, false]);
  });

  it('ein fremder Zug bringt einem Punkte, der Gruppe nichts, und blockiert den Bahnhof', () => {
    const logic = make();
    const { events } = arrive(logic, 2, 3);
    expect(events.map(({ type }) => type)).toEqual(['foreign']);
    expect([logic.board.get(2), logic.shared]).toEqual([R.foreign, 0]);
    expect(logic.press(2)?.type).toBe('jammed');
    run(logic, R.jamS);
    expect(logic.press(2)?.type).toBe('flip');
  });

  it('der goldene Zug lohnt sich allein mehr, im Tunnel hilft er allen', () => {
    const grab = make();
    arrive(grab, 1, null);
    expect([grab.board.get(1), grab.shared]).toEqual([R.gold, 0]);
    expect(R.gold).toBeGreaterThan(R.own);
    const pass = make();
    pass.trains.splice(0, pass.trains.length, { id: 91, owner: null, x: R.tunnel - 0.05 });
    expect(run(pass, 0.1).map(({ type }) => type)).toEqual(['through']);
    expect(pass.shared).toBe(R.goldShared);
  });

  it('alle paar Sekunden rücken alle eine Weiche weiter', () => {
    const logic = make();
    const places = () => logic.junctions.map(({ slot }) => slot);
    expect(places()).toEqual([1, 2, 3, 4]);
    expect(run(logic, R.swapS + 0.05)).toContainEqual({ type: 'swap' });
    expect(places()).toEqual([4, 1, 2, 3]);
    expect(logic.junctions.every(({ open }) => !open)).toBe(true);
  });
});
