import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { FRUIT_KINDS, WORM_RULES as R, WormLogic } from './logic.ts';

const STEP = 1 / 60;
const make = (seed = 3) => new WormLogic([1, 2, 3, 4], createMinigameRng(seed), 45_000);

function run(logic: WormLogic, seconds: number) {
  return Array.from({ length: Math.round(seconds * 60) }, () => logic.step(STEP)).flat();
}

/** Person 1 mit vollen Taschen, dicht am Maul oder weit weg. */
function carrying(logic: WormLogic, pocket: number[], near = true) {
  const who = logic.feeder(1);
  if (!who) throw new Error('Person fehlt');
  const { x, z } = logic.mouth;
  const share = near ? 0.7 : -0.7;
  return Object.assign(who, { pocket, x: x * share, z: z * share });
}

describe('Wurm-Fütterung', () => {
  it('drei passende Früchte zusammen bringen viel mehr als drei einzelne', () => {
    const feed = (portions: number[]) => {
      const logic = make();
      for (const count of portions) {
        carrying(logic, Array<number>(count).fill(logic.wish));
        expect(logic.press(1)?.type).toBe('throw');
        run(logic, R.throwS + 0.05);
      }
      return { points: logic.board.get(1), fed: logic.shared };
    };
    const [menu, single] = [feed([3]), feed([1, 1, 1])];
    expect([menu.fed, single.fed]).toEqual([3, 3]);
    expect(menu.points).toBe(R.points[3]);
    expect(menu.points).toBeGreaterThanOrEqual(single.points * 1.5);
  });

  it('Falsches spuckt er zurück, das Richtige darunter zählt trotzdem', () => {
    const logic = make();
    const who = carrying(logic, [logic.wish, (logic.wish + 1) % FRUIT_KINDS]);
    logic.press(1);
    const types = run(logic, R.throwS + 0.05).map(({ type }) => type);
    expect(types).toEqual(expect.arrayContaining(['fed', 'spit']));
    expect(logic.shared).toBe(1);
    who.pocket = [logic.wish];
    expect(logic.press(1)).toBeNull();
  });

  it('weit weg vom Wurm fällt alles hin, und die Insel läuft davon nicht über', () => {
    const logic = make();
    for (let n = 0; n < 30; n++) {
      carrying(logic, [0, 1, 1], false);
      expect(logic.press(1)?.type).toBe('drop');
    }
    expect(logic.fruits.length).toBeLessThanOrEqual(R.fruits[2] + 3 * FRUIT_KINDS);
    // Jede Sorte bleibt zu haben.
    expect(new Set(logic.fruits.map(({ kind }) => kind)).size).toBe(FRUIT_KINDS);
  });

  it('der Hunger wächst: Ohne Futter beißt er in die Insel und frisst Vorrat weg', () => {
    const logic = make();
    carrying(logic, [logic.wish, logic.wish, logic.wish]);
    logic.press(1);
    run(logic, R.throwS + 0.05);
    expect(logic.shared).toBe(3);
    const events = run(logic, 12);
    expect(events).toContainEqual({ type: 'bite' });
    expect(logic.radius).toBeLessThan(R.radius);
    expect(logic.shared).toBe(0);
    for (const { x, z } of logic.fruits) expect(Math.hypot(x, z)).toBeLessThan(logic.radius);
  });
});
