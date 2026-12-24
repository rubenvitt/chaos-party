/**
 * Würfel schütteln (CHAOS-263): Der Finger hält den Würfelknopf, Wackeln und Zeit ergeben eine
 * Kraft 0…1, Loslassen wirft. Die Kraft ist reine Anzeige (großer Bildschirm, Knopf, Vibration);
 * die Zahl lost der Server aus, unabhängig davon.
 *
 * {@link createShakeMeter} rechnet nur (Zeit und Punkte hinein, Kraft heraus),
 * {@link createShakeLoop} ergänzt den Takt: Kraft abfragen, melden, senden.
 */
import type { Timers } from './moveSender.ts';

export interface ShakePoint {
  readonly x: number;
  readonly y: number;
}

/** Ein kurzer Tipp schüttelt nicht, er wirft einfach. */
export const HOLD_DELAY_MS = 150;
/** Nur halten: Die Kraft wächst in dieser Zeit bis {@link HOLD_POWER}. */
const HOLD_RAMP_MS = 900;
export const HOLD_POWER = 0.45;
/** Weg (px), der die Bewegung ganz auflädt, und ihre Halbwertszeit. */
const MOVE_FULL_PX = 260;
const MOVE_HALF_LIFE_MS = 180;
const MOVE_POWER = 0.75;

/** Takt der Meldungen (≈ 12 je Sekunde) und spätestens nach dieser Zeit eine Wiederholung. */
export const SHAKE_INTERVAL_MS = 80;
export const SHAKE_REPEAT_MS = 240;
const MIN_CHANGE = 0.03;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export interface ShakeMeter {
  move(now: number, point: ShakePoint): void;
  power(now: number): number;
}

export function createShakeMeter(startedAt: number, start: ShakePoint): ShakeMeter {
  let last = start;
  let energy = 0;
  let energyAt = startedAt;
  const decay = (now: number) => {
    energy *= 0.5 ** (Math.max(0, now - energyAt) / MOVE_HALF_LIFE_MS);
    energyAt = now;
  };
  return {
    move(now, point) {
      decay(now);
      energy = clamp01(energy + Math.hypot(point.x - last.x, point.y - last.y) / MOVE_FULL_PX);
      last = point;
    },
    power(now) {
      decay(now);
      const held = now - startedAt - HOLD_DELAY_MS;
      if (held <= 0) return 0;
      return clamp01(HOLD_POWER * clamp01(held / HOLD_RAMP_MS) + MOVE_POWER * energy);
    },
  };
}

export interface ShakeLoop {
  press(point: ShakePoint): void;
  move(point: ShakePoint): void;
  /** Losgelassen: Der Wurf folgt, die letzte Kraft gilt weiter. */
  release(): void;
  /** Abgebrochen (Systemgeste, App-Wechsel): Der Würfel beruhigt sich. */
  cancel(): void;
  readonly held: boolean;
}

export interface ShakeLoopOptions {
  /** An den Server, gedrosselt. */
  readonly send: (power: number) => void;
  /** Jeder Takt, solange der Finger liegt, und 0 am Ende (Knopf, Vibration). */
  readonly onPower: (power: number) => void;
  readonly timers?: Timers;
}

const browserTimers: Timers = {
  now: () => performance.now(),
  setTimeout: (callback, ms) => globalThis.setTimeout(callback, ms),
  clearTimeout: (handle) => {
    globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>);
  },
};

export function createShakeLoop({
  send,
  onPower,
  timers = browserTimers,
}: ShakeLoopOptions): ShakeLoop {
  let meter: ShakeMeter | null = null;
  let timer: unknown = null;
  let sent = 0;
  let sentAt = 0;

  function tick() {
    if (!meter) return;
    const now = timers.now();
    const power = Math.round(meter.power(now) * 100) / 100;
    onPower(power);
    if (Math.abs(power - sent) >= MIN_CHANGE || (power > 0 && now - sentAt >= SHAKE_REPEAT_MS)) {
      sent = power;
      sentAt = now;
      send(power);
    }
    timer = timers.setTimeout(tick, SHAKE_INTERVAL_MS);
  }

  function stop() {
    if (timer !== null) timers.clearTimeout(timer);
    timer = null;
    if (meter) onPower(0);
    meter = null;
  }

  return {
    press(point) {
      stop();
      sent = 0;
      meter = createShakeMeter(timers.now(), point);
      timer = timers.setTimeout(tick, SHAKE_INTERVAL_MS);
    },
    move(point) {
      meter?.move(timers.now(), point);
    },
    release: stop,
    cancel() {
      const shaking = meter !== null && sent > 0;
      stop();
      if (shaking) send(0);
    },
    get held() {
      return meter !== null;
    },
  };
}
