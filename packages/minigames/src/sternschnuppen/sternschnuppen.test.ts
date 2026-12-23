import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { STERN_RULES as R, SternLogic, type SternEvent } from './logic.ts';

const STEP = 1 / 60;

function game() {
  const logic = new SternLogic([1, 2], createMinigameRng(11), 30_000);
  const [me, other] = logic.gazers;
  if (!me || !other) throw new Error('Spieler fehlen');
  // Beide in die Ecken, damit sie nicht aus Versehen fangen.
  Object.assign(me, { x: -R.halfX, z: -R.halfZ });
  Object.assign(other, { x: R.halfX, z: -R.halfZ });
  return { logic, me };
}

/** Läuft bis zum ersten Ereignis dieser Art. */
function until<T extends SternEvent['type']>(
  logic: SternLogic,
  type: T,
): Extract<SternEvent, { type: T }> {
  while (!logic.finished) {
    const found = logic.step(STEP).find((event) => event.type === type);
    if (found) return found as Extract<SternEvent, { type: T }>;
  }
  throw new Error(`${type} kam nie`);
}

describe('Sternschnuppen', () => {
  it('jeder Einschlag hat einen Schatten mit voller Vorwarnzeit', () => {
    const { logic } = game();
    const { star } = until(logic, 'warn');
    const warnedAt = logic.clock.time;
    expect(until(logic, 'impact').star).toBe(star);
    expect(logic.clock.time - warnedAt).toBeCloseTo(R.warnS, 1);
  });

  it('wer darunter steht, wird versengt und kann nicht fangen', () => {
    const { logic, me } = game();
    const { star } = until(logic, 'warn');
    Object.assign(me, { x: star.shape.x, z: star.shape.z });
    expect(until(logic, 'scorch').who).toBe(me);
    expect(me.stunUntil).toBeGreaterThan(logic.clock.time);
    expect(logic.tally.get(1, 'versengt')).toBe(1);
  });

  it('ein Funke zählt beim ersten Aufkommen 3, dann 2, dann 1 und verglüht', () => {
    for (const [hop, points] of R.points.entries()) {
      const { logic, me } = game();
      until(logic, 'impact');
      const spark = logic.sparks[0];
      if (!spark) throw new Error('kein Funke');
      while (spark.hop < hop) logic.step(STEP);
      Object.assign(me, spark.to);
      const caught = until(logic, 'catch');
      expect(caught).toMatchObject({ spark, points });
      expect(logic.board.get(1)).toBe(points);
    }
    const { logic } = game();
    until(logic, 'impact');
    const [spark] = logic.sparks;
    expect(until(logic, 'fade').spark).toBe(spark);
  });

  it('Funken prallen an den Wänden ab und bleiben auf dem Dachboden', () => {
    const { logic } = game();
    while (!logic.finished) {
      logic.step(STEP);
      for (const { to } of logic.sparks) {
        expect(Math.abs(to.x)).toBeLessThanOrEqual(R.halfX);
        expect(Math.abs(to.z)).toBeLessThanOrEqual(R.halfZ);
      }
    }
  });

  it('große Sterne werfen fünf Funken', () => {
    const { logic } = game();
    for (;;) {
      const { star } = until(logic, 'impact');
      if (!logic.isBig(star)) continue;
      const fresh = logic.sparks.filter((spark) => spark.hopAt === logic.clock.time);
      expect(fresh.length).toBeGreaterThanOrEqual(R.bigSparks);
      return;
    }
  });
});
