import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { PFANNE_RULES as R, PfannenLogic } from './logic.ts';

const STEP = 1 / 60;

function game(count: 2 | 4 = 2) {
  const slots = ([1, 2, 3, 4] as const).slice(0, count);
  const logic = new PfannenLogic(slots, createMinigameRng(6), 35_000);
  const [who, other] = logic.cooks;
  if (!who || !other) throw new Error('Spieler fehlen');
  return { logic, who, other };
}

/** Spielt bis kurz vor eine echte Wende und liefert ihren Zeitpunkt. */
function untilFlip(logic: PfannenLogic, lead: number): number {
  const winding = () => logic.phase === 'windup';
  do {
    while (winding()) logic.step(STEP);
    while (!winding()) logic.step(STEP);
  } while (Reflect.get(logic, 'feint'));
  while (logic.clock.time < logic.phaseEnd - lead) logic.step(STEP);
  return logic.phaseEnd;
}

function toCake(logic: PfannenLogic) {
  for (const who of logic.cooks) Object.assign(who, { ...logic.cake, hotAt: 99 });
}

describe('Pfannkuchen-Wende', () => {
  it.each([
    [0.05, R.perfect.points],
    [0.18, R.good.points],
    [0.5, R.rough],
  ])('Absprung %s s vor der Wende bringt %s Punkte', (lead, points) => {
    const { logic, who } = game();
    untilFlip(logic, lead);
    toCake(logic);
    who.hopReadyAt = 0;
    logic.hop(1);
    const landed = [];
    for (let i = 0; i < 40; i++) {
      landed.push(...logic.step(STEP).filter((event) => event.type === 'landed'));
    }
    expect(landed).toEqual([{ type: 'landed', who, points }]);
    expect(logic.onCake(who, 0.5)).toBe(true);
  });

  it('knapp zu spät zählt noch, stehen bleiben macht platt', () => {
    const { logic, who, other } = game();
    const flipAt = untilFlip(logic, 0.02);
    toCake(logic);
    logic.board.set(1, 0);
    logic.board.set(2, 5);
    while (logic.clock.time < flipAt + 0.05) logic.step(STEP);
    logic.hop(1);
    for (let i = 0; i < 12; i++) logic.step(STEP);
    expect(logic.board.get(1)).toBeGreaterThan(0);
    expect(logic.board.get(2)).toBe(5 - R.squashPoints);
    expect(other.stunUntil).toBeGreaterThan(logic.clock.time);
    expect(who.stunUntil).toBeLessThan(logic.clock.time);
  });

  it('neben dem Pfannkuchen brennen die Füße', () => {
    const { logic, who } = game();
    logic.board.set(1, 9);
    for (let i = 0; i < 180; i++) {
      Object.assign(who, { x: -R.panRadius, z: 0 });
      logic.step(STEP);
    }
    expect(logic.board.get(1)).toBeLessThan(9);
  });

  it('die gekippte Pfanne lässt alle rutschen', () => {
    const { logic, who } = game();
    const { x, z } = who;
    for (let i = 0; i < 30; i++) logic.step(STEP);
    const along = (who.x - x) * logic.tilt.x + (who.z - z) * logic.tilt.z;
    expect(along).toBeCloseTo(R.slide * 0.5, 1);
  });

  it('täuscht nie zweimal hintereinander an', () => {
    const { logic } = game();
    let feints = 0;
    let row = 0;
    while (!logic.finished) {
      for (const { type } of logic.step(STEP)) {
        if (type === 'flip') row = 0;
        if (type === 'feint') feints++;
        if (type === 'feint') expect(++row).toBe(1);
      }
    }
    expect(feints).toBeGreaterThan(0);
  });
});
