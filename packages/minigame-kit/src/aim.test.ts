import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import {
  createAim,
  Flights,
  flightShare,
  setAimStick,
  steerAim,
  stepAim,
  throwArc,
} from './aim.ts';
import { BOT_PROFILES } from './bots.ts';

const BOX = { minX: -4, maxX: 4, minY: 0, maxY: 6 };
const STEP = 1 / 60;

describe('Zielkreuz', () => {
  it('läuft mit vollem Stick im vollen Tempo und bleibt in der Fläche', () => {
    const aim = createAim(1, 0, 3);
    setAimStick(aim, 3, 0);
    for (let n = 0; n < 30; n++) stepAim(aim, STEP, 6, BOX);
    expect(aim.x).toBeCloseTo(3);
    for (let n = 0; n < 60; n++) stepAim(aim, STEP, 6, BOX);
    expect(aim.x).toBe(BOX.maxX);
    expect(aim.y).toBe(3);
  });

  it('halber Ausschlag zielt feiner als halb so schnell', () => {
    const aim = createAim(1, 0, 3);
    setAimStick(aim, 0.5, 0);
    expect(aim.stickX).toBeGreaterThan(0.2);
    expect(aim.stickX).toBeLessThan(0.4);
    setAimStick(aim, 0, 0);
    expect([aim.stickX, aim.stickY]).toEqual([0, 0]);
  });

  it('ein Bot bringt sein Zielkreuz ans Ziel', () => {
    const rng = createMinigameRng(3);
    const aim = createAim(1, -3, 1);
    const goal = { x: 2, y: 4 };
    let nearest = Infinity;
    for (let n = 0; n < 180; n++) {
      if (n % 6 === 0) {
        const stick = steerAim(aim, goal, BOT_PROFILES.profi, rng);
        setAimStick(aim, stick.x, stick.y);
      }
      stepAim(aim, STEP, 6, BOX);
      nearest = Math.min(nearest, Math.hypot(aim.x - goal.x, aim.y - goal.y));
    }
    expect(nearest).toBeLessThan(0.15);
  });
});

describe('Würfe', () => {
  it('treffen nach ihrer Flugzeit ein, der frühere zuerst', () => {
    const flights = new Flights<{ readonly x: number }>();
    const slow = flights.launch(1, 0, 1, { x: 5 });
    const fast = flights.launch(2, 0.2, 0.4, { x: 7 });
    expect(slow.id).not.toBe(fast.id);
    expect(flightShare(slow, 0.5)).toBeCloseTo(0.5);
    expect(flights.land(0.5)).toEqual([]);
    expect(flights.land(1.2)).toEqual([fast, slow]);
    expect(flights.list).toEqual([]);
  });

  it('die Bahn beginnt und endet an den Punkten und macht dazwischen einen Bogen', () => {
    const from = { x: 0, y: 1, z: 0 };
    const to = { x: 4, y: 3, z: 8 };
    expect(throwArc(from, to, 0, 2)).toEqual(from);
    expect(throwArc(from, to, 1, 2)).toEqual(to);
    expect(throwArc(from, to, 0.5, 2)).toEqual({ x: 2, y: 4, z: 4 });
  });
});
