import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { WIPPE_RULES as R, WippeLogic } from './logic.ts';

const STEP = 1 / 60;

function game(count: 2 | 4 = 2) {
  const slots = ([1, 2, 3, 4] as const).slice(0, count);
  const logic = new WippeLogic(slots, createMinigameRng(6), 35_000);
  const [who, other] = logic.crew;
  if (!who || !other) throw new Error('Spieler fehlen');
  return { logic, who, other };
}

function run(logic: WippeLogic, seconds: number) {
  const events = [];
  for (let i = 0; i < seconds * 60; i++) events.push(...logic.step(STEP));
  return events;
}

describe('Wippen-Streit', () => {
  it('kippt zur schwereren Seite, das andere Ende geht hoch', () => {
    const { logic, who, other } = game();
    for (let i = 0; i < 90; i++) {
      Object.assign(who, { x: 4, vx: 0 });
      Object.assign(other, { x: 1, vx: 0 });
      logic.step(STEP);
    }
    expect(logic.tilt).toBeGreaterThan(0.2);
    expect(logic.heightAt(-4)).toBeGreaterThan(0.8);
  });

  it('oben gibt es Punkte, ganz oben doppelte, unten keine', () => {
    const { logic } = game(4);
    const spots = [-5, -3, 5, 6];
    for (let i = 0; i < R.payS * 60 + 1; i++) {
      logic.tilt = 0.3;
      for (const [n, who] of logic.crew.entries()) Object.assign(who, { x: spots[n], vx: 0 });
      logic.step(STEP);
    }
    const scores = logic.slots.map((slot) => logic.board.get(slot));
    expect(scores).toEqual([R.topPoints, R.highPoints, 0, 0]);
  });

  it('Schubser wirken nur nach vorn und bringen beim Sturz Punkte', () => {
    const { logic, who, other } = game();
    logic.board.set(2, 5);
    Object.assign(who, { x: 4.8, heading: -Math.PI / 2 });
    Object.assign(other, { x: 5.7 });
    expect(logic.push(1)).toEqual({ type: 'swing', who });
    Object.assign(who, { heading: Math.PI / 2, pushReadyAt: 0 });
    expect(logic.push(1)).toEqual({ type: 'push', who, hit: other });
    expect(run(logic, 0.4)).toContainEqual({ type: 'fall', who: other });
    expect(logic.board.get(2)).toBe(5 - R.fallPoints);
    expect(logic.board.get(1)).toBe(R.pushPoints);
  });

  it('nach dem Pudding geht es auf der hohen Seite weiter, ohne zweiten Sturz', () => {
    const { logic, who } = game();
    who.x = R.half + 1;
    const events = run(logic, R.outS + 0.2);
    expect(events.filter((event) => event.type === 'fall')).toHaveLength(1);
    expect(events).toContainEqual({ type: 'back', who });
  });
});
