/**
 * Stange mit zwei Enden (CHAOS-111, rein): Brett, Leiter oder Bank, die zwei Figuren tragen. Jedes
 * Ende bewegt sich mit der Person, die es hält; die Länge bleibt fest. Ziehen beide in verschiedene
 * Richtungen, heben sie sich auf. Ein Ende ohne Person schleift hinterher. **Ohne Spielregeln.**
 */
import { clampToRect, type Point } from './geometry.ts';
import type { Block } from './vehicle.ts';

export interface RodEnd {
  x: number;
  z: number;
}

export interface Rod {
  readonly a: RodEnd;
  readonly b: RodEnd;
  readonly length: number;
}

/** Stange um eine Mitte; `angle` 0 liegt entlang +z (wie `heading`). */
export function createRod(at: Point, angle: number, length: number): Rod {
  const [dx, dz] = [(Math.sin(angle) * length) / 2, (Math.cos(angle) * length) / 2];
  return { a: { x: at.x - dx, z: at.z - dz }, b: { x: at.x + dx, z: at.z + dz }, length };
}

/** Punkt auf der Stange: 0 = Ende `a`, 1 = Ende `b`. */
export function rodPoint({ a, b }: Rod, t: number): { x: number; z: number } {
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
}

/** Richtung von `a` nach `b` (Radiant um y, 0 = +z). */
export function rodAngle({ a, b }: Rod): number {
  return Math.atan2(b.x - a.x, b.z - a.z);
}

/** Ein Ende verschieben (Weg = Stick mal Tempo mal Zeit). */
export function moveEnd(end: RodEnd, stick: { x: number; y: number }, way: number): void {
  end.x += stick.x * way;
  end.z += stick.y * way;
}

/**
 * Länge wieder herstellen. `shareA` ist der Anteil, den Ende `a` nachgibt: 0,5 bei zwei Personen,
 * 0, wenn nur `a` gehalten wird (dann schleift `b` hinterher).
 */
export function fixLength({ a, b, length }: Rod, shareA: number): void {
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  const gap = Math.hypot(dx, dz) || 1e-6;
  const off = (gap - length) / gap;
  a.x += dx * off * shareA;
  a.z += dz * off * shareA;
  b.x -= dx * off * (1 - shareA);
  b.z -= dz * off * (1 - shareA);
}

/** Schiebt die Stange an der Stelle `t` um (dx, dz); beide Enden geben nach Hebel nach. */
export function pushRod({ a, b }: Rod, t: number, dx: number, dz: number): void {
  const [wa, wb] = [1 - t, t];
  const sum = wa * wa + wb * wb;
  a.x += (dx * wa) / sum;
  a.z += (dz * wa) / sum;
  b.x += (dx * wb) / sum;
  b.z += (dz * wb) / sum;
}

/** Stellen, an denen geprüft wird, ob die Stange irgendwo anstößt. */
const SAMPLES = [0, 0.25, 0.5, 0.75, 1] as const;

/** Hält die Stange (Dicke `radius`) aus Kästen und in einem Rechteck. `true`: Sie stößt an. */
export function blockRod(
  rod: Rod,
  blocks: readonly Block[],
  radius: number,
  halfX: number,
  halfZ: number,
): boolean {
  let hit = false;
  const middle = rodPoint(rod, 0.5);
  const far = rod.length / 2 + radius + 0.3;
  const near = blocks.filter(
    ({ halfX: x, halfZ: z, ...block }) =>
      Math.abs(block.x - middle.x) < x + far && Math.abs(block.z - middle.z) < z + far,
  );
  for (const t of SAMPLES) {
    const at = rodPoint(rod, t);
    const inside = clampToRect(at.x, at.z, halfX - radius, halfZ - radius);
    if (inside.x !== at.x || inside.z !== at.z) pushRod(rod, t, inside.x - at.x, inside.z - at.z);
    for (const block of near) {
      const out = pushOutOfBlock(rodPoint(rod, t), block, radius);
      if (!out) continue;
      hit = true;
      pushRod(rod, t, out.x, out.z);
    }
  }
  return hit;
}

/** Schiebt zwei Stangen auseinander; beide geben gleich nach. `true`: Sie berühren sich. */
export function partRods(first: Rod, second: Rod, reach: number): boolean {
  const [p0, q0] = [rodPoint(first, 0.5), rodPoint(second, 0.5)];
  const far = (first.length + second.length) / 2 + reach;
  if (Math.hypot(q0.x - p0.x, q0.z - p0.z) > far) return false;
  let hit = false;
  for (const s of SAMPLES) {
    for (const t of SAMPLES) {
      const [p, q] = [rodPoint(first, s), rodPoint(second, t)];
      const [dx, dz] = [q.x - p.x, q.z - p.z];
      const gap = Math.hypot(dx, dz);
      if (gap >= reach) continue;
      hit = true;
      const [nx, nz] = gap < 1e-6 ? [1, 0] : [dx / gap, dz / gap];
      const push = (reach - gap) / 2;
      pushRod(first, s, -nx * push, -nz * push);
      pushRod(second, t, nx * push, nz * push);
    }
  }
  return hit;
}

function pushOutOfBlock(at: Point, block: Block, radius: number): Point | null {
  const [dx, dz] = [at.x - block.x, at.z - block.z];
  const [cx, cz] = [limit(dx, block.halfX), limit(dz, block.halfZ)];
  const gap = Math.hypot(dx - cx, dz - cz);
  if (gap >= radius) return null;
  if (gap > 1e-6) {
    const push = radius - gap;
    return { x: ((dx - cx) / gap) * push, z: ((dz - cz) / gap) * push };
  }
  const [outX, outZ] = [block.halfX - Math.abs(dx) + radius, block.halfZ - Math.abs(dz) + radius];
  return outX < outZ
    ? { x: (Math.sign(dx) || 1) * outX, z: 0 }
    : { x: 0, z: (Math.sign(dz) || 1) * outZ };
}

const limit = (value: number, max: number) => Math.max(-max, Math.min(max, value));
