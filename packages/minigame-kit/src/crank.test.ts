import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { BOT_PROFILES } from './bots.ts';
import { BotThumb, StickCrank } from './crank.ts';

const TURN = Math.PI * 2;

interface Loop {
  /** Größe des Kreises im Ring und Lage seiner Mitte. */
  readonly radius?: number;
  readonly at?: readonly [number, number];
  /** Umdrehungen/s, negativ = gegen den Uhrzeigersinn. */
  readonly speed?: number;
  readonly hz?: number;
}

/** Zwei Sekunden Kreisen, wie es der Controller meldet: Totzone, Ringrand, auf 0,01 gerundet. */
function circle({ radius = 1, at = [0, 0], speed = 1.5, hz = 30 }: Loop): StickCrank {
  const crank = new StickCrank();
  for (let n = 0; n <= hz * 2; n++) {
    const angle = (n / hz) * speed * TURN;
    const x = at[0] + Math.sin(angle) * radius;
    const y = at[1] + Math.cos(angle) * radius;
    const length = Math.hypot(x, y);
    const scale = length <= 0.12 ? 0 : (Math.min(1, length) - 0.12) / 0.88 / length;
    crank.move(Math.trunc(x * scale * 100) / 100, Math.trunc(y * scale * 100) / 100);
    for (let step = 0; step < 60 / hz; step++) crank.step(1 / 60);
  }
  return crank;
}

describe('StickCrank', () => {
  it('zählt Umdrehungen mit Richtung', () => {
    expect(circle({}).turns).toBeCloseTo(3, 0);
    expect(circle({ speed: -1.5 }).turns).toBeCloseTo(-3, 0);
    expect(circle({}).speed).toBeGreaterThan(1.3);
    expect(circle({}).speed).toBeLessThan(1.7);
  });

  it.each([
    ['kleiner Kreis', { radius: 0.35 }],
    ['Daumen setzt am Rand des Kreises auf', { radius: 0.5, at: [0.5, 0] }],
    ['Kreis ragt weit über den Ring', { radius: 0.9, at: [-0.9, 0] }],
    ['schnell', { speed: 3 }],
    ['schwaches WLAN, 15 Meldungen je Sekunde', { hz: 15 }],
  ] satisfies [string, Loop][])('%s: gleich viele Umdrehungen', (_name, loop) => {
    const wanted = ('speed' in loop ? loop.speed : 1.5) * 2;
    expect(Math.abs(circle(loop).turns - wanted)).toBeLessThan(0.35);
  });

  it('Rütteln und Stillhalten kurbeln nicht', () => {
    const crank = new StickCrank();
    for (let n = 0; n < 120; n++) {
      crank.move(n % 2 ? 1 : -1, 0);
      crank.step(1 / 60);
    }
    expect(crank.turns).toBe(0);
    const still = circle({});
    for (let n = 0; n < 120; n++) still.step(1 / 60);
    expect(still.speed).toBe(0);
  });

  it('der Bot-Daumen hält die gewünschte Drehzahl', () => {
    const crank = new StickCrank();
    const thumb = new BotThumb(BOT_PROFILES.normal, createMinigameRng(3));
    for (let n = 0; n < 300; n++) {
      const { stick } = thumb.crank(-1.2);
      crank.move(stick?.x ?? 0, stick?.y ?? 0);
      crank.step(1 / 60);
    }
    expect(crank.turns).toBeLessThan(-5);
    expect(crank.turns).toBeGreaterThan(-7);
  });
});
