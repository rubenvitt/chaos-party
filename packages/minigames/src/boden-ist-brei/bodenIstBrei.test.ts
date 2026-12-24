import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { BREI_RULES as R, BreiLogic } from './logic.ts';

const STEP = 1 / 60;

function game(count: 2 | 4 = 2) {
  const slots = ([1, 2, 3, 4] as const).slice(0, count);
  const logic = new BreiLogic(slots, createMinigameRng(6), 40_000);
  const [who, other] = logic.hoppers;
  if (!who || !other) throw new Error('Spieler fehlen');
  return { logic, who, other };
}

/** Stellt die Figur auf ein Kissen der gewünschten Größe. */
function untilFlood(logic: BreiLogic, place: () => void) {
  while (!logic.flooded) {
    place();
    logic.step(STEP);
  }
}

describe('Der Boden ist Brei', () => {
  it('in der Flut verliert ein Herz, wer nicht auf einem Kissen steht', () => {
    const { logic, who, other } = game();
    const [cushion] = logic.cushions;
    if (!cushion) throw new Error('Kissen fehlt');
    const place = () => {
      Object.assign(who, { x: cushion.x, z: cushion.z });
      Object.assign(other, { x: -R.halfX, z: -R.halfZ });
    };
    untilFlood(logic, place);
    place();
    logic.step(STEP);
    expect(who.hearts).toBe(R.hearts);
    expect(other.hearts).toBe(R.hearts - 1);
  });

  it('überladene Kissen gehen schnell unter, richtig beladene halten die Flut aus', () => {
    const { logic, who, other } = game();
    logic.cushions.splice(0, Infinity);
    const base = { bornAt: 0, sunk: 0, load: 0 };
    logic.cushions.push({ id: 900, x: 0, z: 0, ...R.small, ...base });
    const crowd = () => {
      Object.assign(who, { x: -0.4, z: 0 });
      Object.assign(other, { x: 0.45, z: 0 });
    };
    untilFlood(logic, crowd);
    let sunkAfter = 0;
    for (let t = STEP; t < R.floodS && sunkAfter === 0; t += STEP) {
      crowd();
      if (logic.step(STEP).some((event) => event.type === 'sunk')) sunkAfter = t;
    }
    expect(sunkAfter).toBeGreaterThan(1);
    expect(sunkAfter).toBeLessThan(2);
    expect(R.sinkIdle * R.floodS).toBeLessThan(1);
  });

  it('Kissen zählen in der Flut dreifach', () => {
    const { logic, who } = game();
    const [cushion] = logic.cushions;
    const place = () => Object.assign(who, { x: cushion?.x, z: cushion?.z });
    logic.sugars.length = 0;
    untilFlood(logic, place);
    const before = logic.board.get(1);
    for (let i = 0; i < 60; i++) {
      place();
      logic.step(STEP);
    }
    expect(logic.board.get(1) - before).toBe(30);
  });

  it('der Satz trägt über den Brei und Zucker bringt Punkte', () => {
    const { logic, who } = game();
    Object.assign(who, { x: 0, z: 0 });
    logic.sugars.splice(0, Infinity, { id: 900, x: R.leapM, z: 0, bornAt: 0 });
    logic.setStick(1, 1, 0);
    expect(logic.leap(1)).toEqual({ type: 'leap' });
    logic.setStick(1, 0, 0);
    for (let i = 0; i < R.leap.airS * 60 + 1; i++) logic.step(STEP);
    expect(who.x).toBeCloseTo(R.leapM, 0);
    expect(logic.board.get(1)).toBeGreaterThanOrEqual(R.sugarPoints);
    expect(logic.leap(1)).toBeNull();
  });

  it('mit jeder Flut gibt es weniger Plätze', () => {
    const { logic } = game(4);
    const places: number[] = [];
    while (!logic.finished) {
      for (const who of logic.hoppers) who.hearts = R.hearts;
      const events = logic.step(STEP);
      if (events.some((event) => event.type === 'cushions')) {
        places.push(logic.cushions.reduce((sum, cushion) => sum + cushion.holds, 0));
      }
    }
    expect(places.slice(0, 4)).toEqual([5, 4, 4, 3]);
  });
});
