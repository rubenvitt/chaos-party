import { describe, expect, it } from 'vitest';
import {
  createShakeLoop,
  createShakeMeter,
  HOLD_DELAY_MS,
  HOLD_POWER,
  SHAKE_REPEAT_MS,
} from './shake.ts';

const O = { x: 100, y: 100 };

function fakeTimers() {
  let now = 0;
  let next = 1;
  const jobs = new Map<number, { at: number; run: () => void }>();
  return {
    timers: {
      now: () => now,
      setTimeout: (run: () => void, ms: number) => {
        jobs.set(next, { at: now + ms, run });
        return next++;
      },
      clearTimeout: (handle: unknown) => void jobs.delete(handle as number),
    },
    advance(ms: number) {
      const end = now + ms;
      for (;;) {
        const due = [...jobs].filter(([, j]) => j.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        jobs.delete(due[0]);
        now = due[1].at;
        due[1].run();
      }
      now = end;
    },
  };
}

describe('Schüttel-Kraft (CHAOS-263)', () => {
  it('kurzer Tipp: keine Kraft; Halten allein: bis zur halben Kraft', () => {
    const meter = createShakeMeter(0, O);
    expect(meter.power(HOLD_DELAY_MS)).toBe(0);
    expect(meter.power(600)).toBeGreaterThan(0.1);
    expect(meter.power(5000)).toBeCloseTo(HOLD_POWER);
  });

  it('Wackeln treibt sie bis ganz nach oben, Stillhalten lässt sie wieder sinken', () => {
    const meter = createShakeMeter(0, O);
    let now = 0;
    for (let i = 0; i < 75; i++) {
      now += 16;
      meter.move(now, { x: 100 + (i % 2) * 30, y: 100 });
    }
    expect(meter.power(now)).toBe(1);
    expect(meter.power(now + 1500)).toBeLessThan(HOLD_POWER + 0.02);
  });
});

describe('Schüttel-Takt', () => {
  function setup() {
    const clock = fakeTimers();
    const sent: number[] = [];
    const shown: number[] = [];
    const loop = createShakeLoop({
      send: (p) => sent.push(p),
      onPower: (p) => shown.push(p),
      timers: clock.timers,
    });
    return {
      sent,
      shown,
      loop,
      advance: (ms: number) => {
        clock.advance(ms);
      },
    };
  }

  it('Tipp: nichts senden', () => {
    const { loop, advance, sent } = setup();
    loop.press(O);
    advance(100);
    loop.release();
    advance(1000);
    expect(sent).toEqual([]);
    expect(loop.held).toBe(false);
  });

  it('Halten: gedrosselt senden, gleiche Kraft wiederholen, nach dem Loslassen Ruhe', () => {
    const { loop, advance, sent, shown } = setup();
    loop.press(O);
    advance(3000);
    expect(sent.length).toBeGreaterThan(8);
    expect(sent.length).toBeLessThan(3000 / 80);
    const before = sent.length;
    advance(2 * SHAKE_REPEAT_MS + 80);
    expect(sent.length).toBeGreaterThan(before);
    expect(sent.at(-1)).toBeCloseTo(HOLD_POWER);
    loop.release();
    const after = sent.length;
    advance(2000);
    expect(sent).toHaveLength(after);
    expect(shown.at(-1)).toBe(0);
  });

  it('Abbruch meldet Kraft 0', () => {
    const { loop, advance, sent } = setup();
    loop.press(O);
    advance(800);
    loop.cancel();
    expect(sent.at(-1)).toBe(0);
    const count = sent.length;
    loop.cancel();
    expect(sent).toHaveLength(count);
  });
});
