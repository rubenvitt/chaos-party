/**
 * Fahren mit Schwung (rein, CHAOS-107, Familie „Fahrzeuge & Schwung“): Ein Fahrzeug schiebt in
 * Fahrtrichtung, dreht nur begrenzt schnell und rutscht quer, je nachdem, wie viel Halt der Boden
 * gibt. Dazu Bande, feste Kästen und die Seite, von der jemand auffährt. Feste Reihenfolge, kein
 * Zufall: gleiche Eingaben ergeben dieselbe Fahrt. Womit man fährt, was ein Aufprall kostet und
 * wer dafür Punkte bekommt, schreibt jedes Spiel selbst; Prall zwischen Fahrzeugen: `bouncePucks`.
 */
import { headingOf, type Bounds, type Point } from './geometry.ts';
import type { Puck } from './shove.ts';

export interface Vehicle extends Puck {
  /** Fahrtrichtung (Radiant um y, 0 = +z). */
  heading: number;
}

export interface DriveRules {
  /** Tempo bei vollem Schub (m/s). */
  readonly speed: number;
  /** Wie schnell das Tempo dem Schub folgt (1/s). */
  readonly pull: number;
  /** Wie schnell seitliches Rutschen aufhört (1/s): viel = griffig, wenig = Eis. */
  readonly grip: number;
  /** Höchste Drehung (rad/s). */
  readonly turn: number;
}

/** Winkel auf −π … π. */
export function wrapAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

/** Tempo längs (vorwärts positiv) und quer (nach rechts positiv) zur Fahrtrichtung. */
export function vehicleSpeed({ heading, vx, vz }: Vehicle): { along: number; across: number } {
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
  return { along: vx * sin + vz * cos, across: vx * cos - vz * sin };
}

/**
 * Dreht zur gewünschten Richtung (`stick` in Weltachsen, y = +z), höchstens `turn` rad/s. Kleine
 * Abweichungen lenken sanft. Liefert die Drehung in rad/s; ohne Ausschlag bleibt es geradeaus.
 */
export function turnTowards(
  who: { heading: number },
  stick: { readonly x: number; readonly y: number },
  dt: number,
  turn: number,
): number {
  if (dt <= 0 || Math.hypot(stick.x, stick.y) < 0.15) return 0;
  const error = wrapAngle(headingOf(stick.x, stick.y) - who.heading);
  const rate = Math.max(-turn, Math.min(turn, error * 4));
  who.heading = wrapAngle(who.heading + rate * dt);
  return rate;
}

/** Ein Schritt mit Schub 0 … 1: längs zieht der Motor, quer bremst der Halt, dann rollt es. */
export function driveVehicle(who: Vehicle, thrust: number, dt: number, rules: DriveRules): void {
  let { along, across } = vehicleSpeed(who);
  along += (thrust * rules.speed - along) * Math.min(1, rules.pull * dt);
  across *= Math.exp(-rules.grip * dt);
  const [sin, cos] = [Math.sin(who.heading), Math.cos(who.heading)];
  who.vx = along * sin + across * cos;
  who.vz = along * cos - across * sin;
  who.x += who.vx * dt;
  who.z += who.vz * dt;
}

/** Schwung an einer Fläche mit Normale (`nx`, `nz`) umkehren; liefert das Tempo des Aufpralls. */
function reflect(puck: Puck, nx: number, nz: number, bounce: number): number {
  const into = -(puck.vx * nx + puck.vz * nz);
  if (into <= 0) return 0;
  puck.vx += nx * into * (1 + bounce);
  puck.vz += nz * into * (1 + bounce);
  return into;
}

/** Hält ein rundes Ding in `bounds` und wirft es von der Bande zurück (0 = nicht berührt). */
export function bounceBounds(puck: Puck, bounds: Bounds, radius: number, bounce: number): number {
  if (bounds.kind === 'circle') {
    const gap = Math.hypot(puck.x, puck.z);
    const limit = bounds.radius - radius;
    if (gap <= limit) return 0;
    const [nx, nz] = [-puck.x / gap, -puck.z / gap];
    puck.x = -nx * limit;
    puck.z = -nz * limit;
    return reflect(puck, nx, nz, bounce);
  }
  let hit = 0;
  const [limitX, limitZ] = [bounds.halfX - radius, bounds.halfZ - radius];
  if (Math.abs(puck.x) > limitX) {
    const side = Math.sign(puck.x);
    puck.x = side * limitX;
    hit = reflect(puck, -side, 0, bounce);
  }
  if (Math.abs(puck.z) > limitZ) {
    const side = Math.sign(puck.z);
    puck.z = side * limitZ;
    hit = Math.max(hit, reflect(puck, 0, -side, bounce));
  }
  return hit;
}

/** Fester Kasten (Regal, Theke), achsparallel. */
export interface Block extends Point {
  readonly halfX: number;
  readonly halfZ: number;
}

/** Schiebt ein rundes Ding aus festen Kästen und lässt es abprallen; liefert den härtesten Prall. */
export function bounceBlocks(
  puck: Puck,
  blocks: readonly Block[],
  radius: number,
  bounce: number,
): number {
  let hit = 0;
  for (const { halfX, halfZ, x, z } of blocks) {
    const [dx, dz] = [puck.x - x, puck.z - z];
    const [cx, cz] = [clamp(dx, halfX), clamp(dz, halfZ)];
    const gap = Math.hypot(dx - cx, dz - cz);
    if (gap >= radius) continue;
    let [nx, nz] = [0, 0];
    let out: number;
    if (gap > 1e-6) {
      [nx, nz, out] = [(dx - cx) / gap, (dz - cz) / gap, radius - gap];
    } else if (halfX - Math.abs(dx) < halfZ - Math.abs(dz)) {
      // Mitte im Kasten: über die nächste Seite hinaus.
      [nx, out] = [Math.sign(dx) || 1, halfX - Math.abs(dx) + radius];
    } else {
      [nz, out] = [Math.sign(dz) || 1, halfZ - Math.abs(dz) + radius];
    }
    puck.x += nx * out;
    puck.z += nz * out;
    hit = Math.max(hit, reflect(puck, nx, nz, bounce));
  }
  return hit;
}

/** Führt die Strecke von `a` nach `b` frei an allen Kästen vorbei (mit `margin` Abstand)? */
export function clearWay(a: Point, b: Point, blocks: readonly Block[], margin: number): boolean {
  return blocks.every(({ halfX, halfZ, x, z }) => {
    let [from, to] = [0, 1];
    for (const [start, end, half] of [
      [a.x - x, b.x - x, halfX + margin],
      [a.z - z, b.z - z, halfZ + margin],
    ] as const) {
      const step = end - start;
      if (Math.abs(step) < 1e-9) {
        if (Math.abs(start) >= half) return true;
        continue;
      }
      const [first, second] = [(-half - start) / step, (half - start) / step];
      from = Math.max(from, Math.min(first, second));
      to = Math.min(to, Math.max(first, second));
    }
    return from >= to;
  });
}

/** Nächster Zwischenhalt auf dem Weg um Kästen herum (`goal` selbst, wenn der Weg frei ist). */
export function wayAround(
  from: Point,
  goal: Point,
  blocks: readonly Block[],
  margin: number,
): Point {
  if (clearWay(from, goal, blocks, margin)) return goal;
  const reach = margin + 0.15;
  let [best, bestCost]: [Point, number] = [goal, Infinity];
  for (const { halfX, halfZ, x, z } of blocks) {
    for (const [sx, sz] of [
      [-1, -1],
      [-1, 1],
      [1, -1],
      [1, 1],
    ] as const) {
      const corner = { x: x + sx * (halfX + reach), z: z + sz * (halfZ + reach) };
      const near = Math.hypot(corner.x - from.x, corner.z - from.z);
      if (near < 0.25 || !clearWay(from, corner, blocks, margin)) continue;
      const rest = Math.hypot(goal.x - corner.x, goal.z - corner.z);
      const cost = near + rest + (clearWay(corner, goal, blocks, margin) ? 0 : 4);
      if (cost < bestCost) [best, bestCost] = [corner, cost];
    }
  }
  return best;
}

export type RamSide = 'vorn' | 'seite' | 'hinten';

/** Von welcher Seite `other` ein Fahrzeug berührt, aus Sicht des Getroffenen. */
export function ramSide(victim: Vehicle, other: Point): RamSide {
  const way = headingOf(other.x - victim.x, other.z - victim.z);
  const angle = Math.abs(wrapAngle(way - victim.heading));
  if (angle < Math.PI / 4) return 'vorn';
  return angle > (Math.PI * 5) / 8 ? 'hinten' : 'seite';
}

const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));
