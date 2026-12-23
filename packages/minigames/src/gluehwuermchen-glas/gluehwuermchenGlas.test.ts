import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { GLAS_RULES as R, GlasLogic, loadPoints } from './logic.ts';

const STEP = 1 / 60;

function game() {
  const logic = new GlasLogic([1, 2], createMinigameRng(4), 35_000);
  const who = logic.collector(1);
  if (!who) throw new Error('Slot 1 fehlt');
  // Freie Bahn: Würmchen und Motten weg, das Spiel stellt sie einzeln hin.
  for (const worm of logic.worms) worm.backAt = 999;
  for (const moth of logic.moths) moth.fleeUntil = 999;
  return { logic, who };
}

describe('Glühwürmchen-Glas', () => {
  it('ein volles Glas zählt überproportional', () => {
    expect([1, 2, 4, 8].map(loadPoints)).toEqual([1, 2, 6, 18]);
    for (let n = 2; n <= R.capacity; n++) {
      expect(loadPoints(n) / n).toBeGreaterThanOrEqual(loadPoints(n - 1) / (n - 1));
    }
  });

  it('sammelt im Vorbeigehen und wertet erst am eigenen Nest', () => {
    const { logic, who } = game();
    const worm = logic.worms[0];
    if (!worm) throw new Error('kein Würmchen');
    Object.assign(who, { x: 0, z: 0 });
    Object.assign(worm, { x: 0.3, z: 0, backAt: 0 });
    expect(logic.step(STEP)).toContainEqual({ type: 'catch', who });
    expect(who.jar).toBe(1);
    expect(logic.isOut(worm)).toBe(false);
    // Fremdes Nest: nichts.
    who.jar = 4;
    Object.assign(who, logic.collector(2)?.nest);
    logic.step(STEP);
    expect(logic.board.get(1)).toBe(0);
    Object.assign(who, who.nest);
    expect(logic.step(STEP)).toContainEqual({ type: 'deliver', who, points: 6 });
    expect(logic.board.get(1)).toBe(6);
    expect(who.jar).toBe(0);
  });

  it('Motten kommen erst zu hellen Gläsern, beißen und fliegen davon', () => {
    const { logic, who } = game();
    const moth = logic.moths[0];
    if (!moth) throw new Error('keine Motte');
    Object.assign(who, { x: 0, z: 0, jar: R.glowFrom - 1 });
    Object.assign(moth, { x: 0.4, z: 0, fleeUntil: 0 });
    logic.step(STEP);
    expect(moth.target).toBeNull();
    Object.assign(moth, { x: 0.4, z: 0 });
    who.jar = 5;
    expect(logic.step(STEP)).toContainEqual({ type: 'bite', who });
    expect(who.jar).toBe(3);
    expect(moth.fleeUntil).toBeGreaterThan(logic.clock.time);
  });

  it('Deckel zu: Motte prallt ab, aber man sammelt nichts; danach Abklingzeit', () => {
    const { logic, who } = game();
    const [moth, worm] = [logic.moths[0], logic.worms[0]];
    if (!moth || !worm) throw new Error('fehlt');
    Object.assign(who, { x: 0, z: 0, jar: 5 });
    expect(logic.closeLid(1)).toEqual({ type: 'lid', who });
    expect(logic.closeLid(1)).toBeNull();
    Object.assign(moth, { x: 0.4, z: 0, fleeUntil: 0 });
    Object.assign(worm, { x: 0.3, z: 0, backAt: 0 });
    expect(logic.step(STEP)).toContainEqual({ type: 'bounce', who });
    expect(who.jar).toBe(5);
    expect(logic.isOut(worm)).toBe(true);
  });

  it('was am Ende im Glas bleibt, zählt nicht', () => {
    const { logic, who } = game();
    Object.assign(who, { x: 0, z: 0, jar: 3 });
    while (!logic.finished) logic.step(STEP);
    expect(logic.board.get(1)).toBe(0);
    expect(logic.closeLid(1)).toBeNull();
  });
});
