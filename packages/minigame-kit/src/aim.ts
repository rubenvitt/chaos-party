/**
 * Zielkreuz und Wurfbahn (rein, CHAOS-100, ADR-021 Nachtrag 11): ein Zielpunkt, den der Stick
 * über eine Fläche schiebt, Würfe mit Flugzeit und ihre Bahn. Worauf gezielt wird, was ein
 * Treffer zählt und wer ausweicht, schreibt jedes Spiel selbst. Optik: `buildCrosshair` in
 * `./babylon`.
 */
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';
import { gaussian, noisyStick, type BotProfile } from './bots.ts';

/** Zielpunkt eines Platzes; die Fläche (Wand x/y oder Boden x/z) legt das Spiel fest. */
export interface AimState {
  readonly slot: Slot;
  x: number;
  y: number;
  stickX: number;
  stickY: number;
}

export interface AimBox {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

/**
 * Kleine Ausschläge werden feiner, damit man am Handy ein Ziel genau trifft und trotzdem schnell
 * über die Fläche kommt (1 = gleichmäßig).
 */
export const AIM_CURVE = 1.6;

export function createAim(slot: Slot, x: number, y: number): AimState {
  return { slot, x, y, stickX: 0, stickY: 0 };
}

export function setAimStick(aim: AimState, x: number, y: number): void {
  const length = Math.hypot(x, y);
  // Länge höchstens 1, darunter nach der Kurve gestaucht.
  const scale = length > 1 ? 1 / length : length ** (AIM_CURVE - 1);
  aim.stickX = x * scale;
  aim.stickY = y * scale;
}

/** Schiebt den Zielpunkt mit dem Stick, höchstens `speed` Einheiten/s, innerhalb von `box`. */
export function stepAim(aim: AimState, dt: number, speed: number, box: AimBox): void {
  aim.x = Math.max(box.minX, Math.min(box.maxX, aim.x + aim.stickX * speed * dt));
  aim.y = Math.max(box.minY, Math.min(box.maxY, aim.y + aim.stickY * speed * dt));
}

/** Ein Wurf in der Luft. */
export interface Flight {
  readonly id: number;
  readonly slot: Slot;
  readonly thrownAt: number;
  readonly landAt: number;
}

/** 0 beim Abwurf, 1 beim Eintreffen. */
export function flightShare(flight: Flight, now: number): number {
  return Math.min(1, Math.max(0, (now - flight.thrownAt) / (flight.landAt - flight.thrownAt)));
}

/** Würfe mit fester Flugzeit: `launch` wirft, `land` liefert die eingetroffenen in Reihenfolge. */
export class Flights<T extends object> {
  readonly list: (T & Flight)[] = [];
  private serial = 0;

  launch(slot: Slot, now: number, flightS: number, data: T): T & Flight {
    const flight = { ...data, id: this.serial++, slot, thrownAt: now, landAt: now + flightS };
    this.list.push(flight);
    return flight;
  }

  land(now: number): (T & Flight)[] {
    const landed = this.list.filter(({ landAt }) => now >= landAt);
    for (const flight of landed) this.list.splice(this.list.indexOf(flight), 1);
    return landed.sort((a, b) => a.landAt - b.landAt);
  }
}

export interface Spot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Punkt der Wurfbahn von `from` nach `to`; `apex` = Bauch der Bahn über der Geraden. */
export function throwArc(from: Spot, to: Spot, share: number, apex: number) {
  return {
    x: from.x + (to.x - from.x) * share,
    y: from.y + (to.y - from.y) * share + 4 * apex * share * (1 - share),
    z: from.z + (to.z - from.z) * share,
  };
}

/**
 * Stick eines Bots, der sein Zielkreuz zu `to` schiebt: weit weg voll, kurz davor sachte, mit
 * Lenkungsrauschen und einem Wackler von bis zu `wobble` × `aimNoise` um das Ziel.
 */
export function steerAim(
  aim: AimState,
  to: { readonly x: number; readonly y: number },
  profile: BotProfile,
  rng: MinigameRng,
  wobble = 1.2,
): { x: number; y: number } {
  const dx = to.x + gaussian(rng) * profile.aimNoise * wobble - aim.x;
  const dy = to.y + gaussian(rng) * profile.aimNoise * wobble - aim.y;
  const gap = Math.hypot(dx, dy);
  if (gap < 0.06) return { x: 0, y: 0 };
  const stick = noisyStick(Math.atan2(dy, dx), profile, rng);
  const ease = Math.min(1, gap / 2);
  return { x: stick.x * ease, y: stick.y * ease };
}
