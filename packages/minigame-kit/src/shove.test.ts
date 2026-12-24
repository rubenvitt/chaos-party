import { describe, expect, it } from 'vitest';
import {
  bouncePucks,
  comeBack,
  createShover,
  fallHeight,
  fallOut,
  isOut,
  isSafe,
  returners,
  shove,
  stepShover,
} from './shove.ts';
import { stunWalker } from './movement.ts';

const RULES = { speed: 4, friction: 3 };

describe('Schubsen', () => {
  it('Schwung klingt ab und kommt zum Laufen dazu; benommen rutscht man nur', () => {
    const who = createShover(1, 0, 0);
    who.stickX = 1;
    shove(who, 0, 2, 6, null, 0);
    stepShover(who, 0.1, 0, RULES);
    expect(who.x).toBeCloseTo(0.4);
    expect(who.z).toBeCloseTo(0.6);
    expect(who.vz).toBeCloseTo(6 * Math.exp(-0.3));
    stunWalker(who, 0, 1);
    const x = who.x;
    stepShover(who, 0.1, 0.1, RULES);
    expect(who.x).toBe(x);
    expect(who.z).toBeGreaterThan(0.6);
  });

  it('ein Sturz zählt für den letzten Schubser, aber nur kurz danach', () => {
    const who = createShover(1, 0, 0);
    shove(who, 1, 0, 5, 3, 10);
    expect(fallOut(who, 11, 2, 1.5)).toBe(3);
    shove(who, 1, 0, 5, 3, 20);
    expect(fallOut(who, 22, 2, 1.5)).toBeNull();
  });

  it('draußen, zurück und geschützt', () => {
    const who = createShover(2, 1, 1);
    expect(returners([who], 5)).toEqual([]);
    fallOut(who, 5, 2, 1);
    expect(isOut(who)).toBe(true);
    expect(fallHeight(who, 5.5, 9)).toBeCloseTo(-2.25);
    expect(fallHeight(who, 6.9, 3)).toBe(-3);
    who.stickX = 1;
    stepShover(who, 0.1, 6, RULES);
    expect(who.x).toBe(1);
    expect(returners([who], 6.9)).toEqual([]);
    expect(returners([who], 7)).toEqual([who]);
    comeBack(who, { x: 0, z: 0 }, 7, 1);
    expect(isSafe(who, 7.5)).toBe(true);
    expect(isSafe(who, 8)).toBe(false);
    expect(returners([who], 9)).toEqual([]);
  });
});

describe('Prall', () => {
  const puck = (x: number, vx: number) => ({ x, z: 0, vx, vz: 0 });

  it('elastisch tauschen zwei gleich schwere den Schwung', () => {
    const [a, b] = [puck(0, 4), puck(0.9, 0)];
    const [hit] = bouncePucks([a, b], 1, 1);
    expect(hit).toMatchObject({ speed: 4, fromA: 4 });
    expect(hit?.fromB).toBeCloseTo(0);
    expect(a.vx).toBeCloseTo(0);
    expect(b.vx).toBeCloseTo(4);
    expect(b.x - a.x).toBeCloseTo(1);
  });

  it('ohne Rückprall sind danach beide gleich schnell; der Gesamtschwung bleibt', () => {
    const [a, b] = [puck(0, 5), puck(0.5, -1)];
    bouncePucks([a, b], 1, 0);
    expect(a.vx).toBeCloseTo(2);
    expect(b.vx).toBeCloseTo(2);
  });

  it('wer sich entfernt oder weit weg ist, prallt nicht', () => {
    expect(bouncePucks([puck(0, -1), puck(0.9, 1)], 1, 1)).toEqual([]);
    expect(bouncePucks([puck(0, 4), puck(2, 0)], 1, 1)).toEqual([]);
  });
});
