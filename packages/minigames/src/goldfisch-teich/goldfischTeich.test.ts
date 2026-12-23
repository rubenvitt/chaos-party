import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { TEICH_RULES as R, TeichLogic, catchPoints, weight } from './logic.ts';

const STEP = 1 / 60;

function game(near: number) {
  const logic = new TeichLogic([1, 2], createMinigameRng(7), 35_000);
  const me = logic.angler(1);
  if (!me) throw new Error('Slot 1 fehlt');
  logic.duck(1);
  logic.step(STEP);
  // `near` gewöhnliche Fische vor den eigenen Steg, alle anderen in die Teichmitte.
  const plain = logic.fish.filter((fish) => !fish.golden);
  for (const fish of logic.fish) Object.assign(fish, { x: 0, z: 0 });
  for (const fish of plain.slice(0, near)) {
    Object.assign(fish, { ...me.zone, mood: 'verweilt', until: 99, dock: 1 });
  }
  return { logic, me };
}

describe('Goldfisch-Teich', () => {
  it('mehrere Fische auf einmal zählen mehr als einzeln', () => {
    expect([0, 1, 2, 3, 4].map(catchPoints)).toEqual([0, 1, 3, 6, 10]);
    const { logic, me } = game(3);
    expect(logic.release(1)).toEqual({ type: 'snap', who: me, fish: 3, points: 6 });
    expect(logic.board.get(1)).toBe(6);
    expect(logic.inReach(me)).toEqual([]);
  });

  it('der Goldfisch wiegt doppelt', () => {
    const { logic, me } = game(1);
    const golden = logic.fish.find((fish) => fish.golden);
    if (!golden) throw new Error('kein Goldfisch');
    Object.assign(golden, me.zone);
    expect(weight(logic.inReach(me))).toBe(3);
    expect(logic.release(1)).toMatchObject({ fish: 2, points: 6 });
  });

  it('zu viele auf einmal: Das Netz reißt, keine Punkte, alle fliehen', () => {
    const { logic, me } = game(R.netHolds + 1);
    expect(logic.release(1)).toEqual({ type: 'torn', who: me });
    expect(logic.board.get(1)).toBe(0);
    expect(logic.fish.filter((fish) => fish.mood === 'flieht')).toHaveLength(R.netHolds + 1);
  });

  it('Fische schwimmen nur zu geduckten Anglern', () => {
    const logic = new TeichLogic([1, 2], createMinigameRng(3), 35_000);
    logic.duck(1);
    const visits = new Set<number | null>();
    while (!logic.finished) {
      logic.step(STEP);
      for (const fish of logic.fish) visits.add(fish.dock);
    }
    expect(visits).toEqual(new Set([null, 1]));
  });

  it('nach dem Zuschnappen dauert es, bis man wieder geduckt ist', () => {
    const { logic, me } = game(0);
    logic.release(1);
    expect(logic.tally.get(1, 'leer')).toBe(1);
    logic.duck(1);
    logic.step(STEP);
    expect(me.duckedAt).toBeNull();
    // Loslassen, bevor man geduckt war, tut nichts.
    expect(logic.release(1)).toBeNull();
    logic.duck(1);
    for (let i = 0; i < R.snapS * 60 + 1; i++) logic.step(STEP);
    expect(me.duckedAt).not.toBeNull();
  });
});
