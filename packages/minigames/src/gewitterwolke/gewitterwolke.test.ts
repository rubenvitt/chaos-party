import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { WOLKE_RULES as R, WolkenLogic } from './logic.ts';

const STEP = 1 / 60;

function game(count: 2 | 4 = 2) {
  const slots = ([1, 2, 3, 4] as const).slice(0, count);
  const logic = new WolkenLogic(slots, createMinigameRng(6), 35_000);
  const [who, other] = logic.walkers;
  if (!who || !other) throw new Error('Spieler fehlen');
  return { logic, who, other };
}

describe('Gewitterwolke', () => {
  it('verfolgt immer die Führung', () => {
    const { logic, other } = game();
    logic.board.set(2, 5);
    Object.assign(other, { x: 6, z: -3 });
    const before = Math.hypot(logic.cloud.x - 6, logic.cloud.z + 3);
    for (let i = 0; i < 30; i++) logic.step(STEP);
    expect(logic.cloud.target).toBe(2);
    expect(Math.hypot(logic.cloud.x - 6, logic.cloud.z + 3)).toBeLessThan(before - 1);
  });

  it('der Blitz kostet Punkte und lädt auf, vorher wird gewarnt', () => {
    const { logic, who, other } = game();
    logic.board.set(1, 9);
    let warnedAt = 0;
    for (;;) {
      Object.assign(who, { x: logic.cloud.x, z: logic.cloud.z });
      Object.assign(other, { x: -R.halfX, z: -R.halfZ });
      logic.rays.length = 0;
      const events = logic.step(STEP);
      if (events.some((event) => event.type === 'warn')) warnedAt = logic.clock.time;
      if (!events.some((event) => event.type === 'strike')) continue;
      expect(events).toContainEqual(expect.objectContaining({ hits: [who] }));
      break;
    }
    expect(logic.clock.time - warnedAt).toBeCloseTo(R.warnS, 1);
    expect(logic.board.get(1)).toBe(9 - R.strikePoints);
    expect(logic.isCharged(who)).toBe(true);
    expect(logic.isCharged(other)).toBe(false);
  });

  it('aufgeladen gibt A den Blitz weiter und klaut höchstens, was da ist', () => {
    const { logic, who, other } = game();
    logic.board.set(2, 2);
    who.chargedUntil = 5;
    Object.assign(who, { x: 0, z: 0 });
    Object.assign(other, { x: 2, z: 0 });
    expect(logic.zap(1)).toEqual({ type: 'zap', from: who, to: other });
    expect([logic.board.get(1), logic.board.get(2)]).toEqual([2, 0]);
    expect(logic.zap(1)).toBeNull();
    // Schonzeit: Man kann niemanden mehrmals hintereinander treffen.
    who.chargedUntil = 5;
    expect(logic.zapTarget(who)).toBeNull();
  });

  it('ohne Ladung oder außer Reichweite passiert nichts', () => {
    const { logic, who, other } = game();
    expect(logic.zap(1)).toBeNull();
    who.chargedUntil = 5;
    Object.assign(who, { x: -4, z: 0 });
    Object.assign(other, { x: -4 + R.zapRange + 0.1, z: 0 });
    expect(logic.zap(1)).toBeNull();
    expect(logic.isCharged(who)).toBe(true);
  });

  it('Sonnenstrahlen zählen 1', () => {
    const { logic, who } = game();
    logic.rays.push({ id: 900, x: who.x, z: who.z, bornAt: 0 });
    logic.step(STEP);
    expect(logic.board.get(1)).toBe(1);
  });
});
