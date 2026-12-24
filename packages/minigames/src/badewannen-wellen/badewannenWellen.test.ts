import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { WANNE_RULES as R, WannenLogic } from './logic.ts';

const STEP = 1 / 60;

function game(count: 2 | 4 = 2) {
  const slots = ([1, 2, 3, 4] as const).slice(0, count);
  const logic = new WannenLogic(slots, createMinigameRng(6), 41_000);
  const [who, other] = logic.bathers;
  if (!who || !other) throw new Error('Spieler fehlen');
  return { logic, who, other };
}

function run(logic: WannenLogic, seconds: number) {
  const events = [];
  for (let i = 0; i < seconds * 60; i++) events.push(...logic.step(STEP));
  return events;
}

/** Nur eine Ente schwimmt, die anderen sind schon verschluckt. */
function alone() {
  const all = game();
  const [duck] = all.logic.ducks;
  if (!duck) throw new Error('Ente fehlt');
  for (const one of all.logic.ducks) one.sunk = one !== duck;
  Object.assign(all.other, { x: -6, z: -3 });
  return { ...all, duck };
}

describe('Badewannen-Wellen', () => {
  it('die Welle färbt Enten und schiebt sie weg', () => {
    const { logic, who, duck } = alone();
    Object.assign(who, { x: 3, z: 0, lastSplashAt: -9, splashReadyAt: 0 });
    Object.assign(duck, { x: 4, z: 0 });
    expect(logic.splash(1)).toEqual({ type: 'jump' });
    const events = run(logic, 0.7);
    expect(events).toContainEqual({ type: 'dye', duck });
    expect(duck.owner).toBe(1);
    expect(duck.x).toBeGreaterThan(4.3);
  });

  it('wer länger wartet, schafft eine größere Welle', () => {
    const { logic, who } = game();
    who.lastSplashAt = 0;
    expect(logic.reach(who)).toBeCloseTo(R.wave.small, 1);
    run(logic, R.swellS);
    expect(logic.reach(who)).toBeCloseTo(R.wave.big, 1);
  });

  it('nach dem Strudel zählen nur gefärbte Enten, die noch schwimmen', () => {
    const { logic, duck } = alone();
    const [, lost] = logic.ducks;
    if (!lost) throw new Error('Ente fehlt');
    Object.assign(lost, { x: 0.3, z: 0, owner: 2, sunk: false });
    Object.assign(duck, { x: 6, z: 3.6, owner: 1 });
    const events = run(logic, R.calmS + R.gurgleS + R.whirlS + 0.05);
    expect(events).toContainEqual({ type: 'sunk', duck: lost });
    expect([logic.board.get(1), logic.board.get(2)]).toEqual([R.duckPoints, 0]);
    expect([lost.sunk, lost.owner]).toEqual([false, null]);
  });

  it('der Strudel verschluckt auch Badende, wer sie hineinspült, bekommt Punkte', () => {
    const { logic, who, other } = game();
    logic.board.set(1, 5);
    run(logic, R.calmS + R.gurgleS + 0.1);
    expect(logic.phase).toBe('whirl');
    Object.assign(who, { x: 0.2, z: 0, pushedBy: 2, pushedAt: logic.clock.time });
    Object.assign(other, { x: 5, z: 3 });
    expect(logic.step(STEP)).toContainEqual({ type: 'fall', who });
    expect(logic.board.get(1)).toBe(5 - R.sunkPoints);
    expect(logic.board.get(2)).toBe(R.pushPoints);
  });
});
