/**
 * Gemeinsamer Rahmen aller Mikro-Spiele (CHAOS-90, eigene Datei seit CHAOS-113): Uhr,
 * Teilnehmer, Ende und Punkte für „fertig nach t s“. Rein.
 */
import type { BotAction } from '@chaos-party/minigame-kit';
import type { Slot } from '@chaos-party/minigame-sdk';
import { EPS, type MicroGame, type MicroInfo } from './micro.ts';

/** Gemeinsamer Rahmen: Uhr, Teilnehmer, Ende. */
export abstract class BaseMicro implements MicroGame {
  time = 0;
  protected readonly limitS: number;

  constructor(
    readonly info: MicroInfo,
    readonly slots: readonly Slot[],
  ) {
    this.limitS = info.durationMs / 1000;
  }

  get finished(): boolean {
    return this.time >= this.limitS - EPS || this.slots.every((slot) => this.done(slot));
  }

  get remainingS(): number {
    return Math.max(0, this.limitS - this.time);
  }

  /** Letzter Stick je Slot (Mikro-Spiele ohne Stick lesen ihn nicht). */
  protected readonly sticks = new Map<Slot, { x: number; y: number }>();

  step(dt: number): void {
    if (this.finished) return;
    this.time += dt;
    this.advance?.(dt);
  }

  stick(slot: Slot, x: number, y: number): void {
    this.sticks.set(slot, { x: clamp1(x), y: clamp1(y) });
  }

  /** Punkte für „fertig nach t s“: früher ist mehr (über allen Teilpunkten). */
  protected finishScore(at: number): number {
    return 1000 + Math.round((this.limitS - at) * 100);
  }

  /** Zeit lassen (Fliege, Messer); Mikro-Spiele ohne Bewegung brauchen es nicht. */
  protected advance?(dt: number): void;
  abstract press(slot: Slot, button: 'a' | 'b'): void;
  abstract done(slot: Slot): boolean;
  abstract scores(): { slot: Slot; score: number }[];
  abstract status(slot: Slot): string | undefined;
}

/** Bot-Hilfe: einmal drücken. */
export const PRESS_A: BotAction = { press: ['a'] };

/** Auf −1 … 1 begrenzen (Stick, Feld einer Bahn). */
export function clamp1(value: number): number {
  return Math.max(-1, Math.min(1, value));
}
