import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { KREBS_RULES as R, KrebsLogic, type KrebsEvent } from './logic.ts';

const STEP = 1 / 60;

function game() {
  const logic = new KrebsLogic([1, 2], createMinigameRng(7), 60_000);
  const me = logic.crab(1);
  const other = logic.crab(2);
  if (!me || !other) throw new Error('Spieler fehlt');
  return { logic, me, other };
}
function run(logic: KrebsLogic, seconds: number): KrebsEvent[] {
  return Array.from({ length: Math.round(seconds / STEP) }, () => logic.step(STEP)).flat();
}

describe('Krebsgang', () => {
  /** Ohne Steine und Wellen. */
  function beach() {
    const all = game();
    all.logic.rocks.length = 0;
    return all;
  }

  it('läuft quer zum Stick: hoch heißt rechts, rechts heißt runter', () => {
    const { logic, me } = beach();
    const { x, z } = me;
    logic.steer(1, 0, 1);
    run(logic, 0.5);
    expect(me.x).toBeGreaterThan(x + 1);
    expect(me.z).toBeCloseTo(z, 1);
    logic.steer(1, 1, 0);
    run(logic, 0.5);
    expect(me.z).toBeLessThan(z - 1);
  });

  it('an der Burg zählt die Strecke, dann geht es zurück', () => {
    const { logic, me } = beach();
    me.x = R.goalX - 0.2;
    logic.steer(1, 0, 1);
    expect(run(logic, 0.3)).toContainEqual({ type: 'castle', slot: 1 });
    expect([me.legs, logic.way(me)]).toEqual([1, -1]);
    expect(me.distance).toBeGreaterThanOrEqual(R.legM - 1);
  });

  it('die Welle spült weg, wer läuft, und lässt liegen, wer gräbt', () => {
    const { logic, me, other } = beach();
    for (const crab of [me, other]) Object.assign(crab, { x: 0 });
    logic.wave = { id: 0, way: -1, at: 0 };
    logic.steer(1, 1, 0);
    const events = run(logic, 1.8);
    expect(events).toContainEqual({ type: 'washed', slot: 1 });
    expect(events).toContainEqual({ type: 'dug', slot: 2 });
    expect(me.x).toBeLessThan(-R.wave.wash * 0.8);
    expect(other.x).toBeGreaterThan(-R.wave.wash * 0.5);
  });

  it('jede Welle kündigt sich an', () => {
    const waves = run(game().logic, 25).flatMap((event) => ('wave' in event ? [event.type] : []));
    expect(waves.length).toBeGreaterThan(5);
    waves.forEach((type, index) => {
      expect(type).toBe(index % 2 === 0 ? 'warn' : 'wave');
    });
  });
});
