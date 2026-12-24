/**
 * Schubsen und Runterfallen ohne Physik-Engine (rein, CHAOS-96, Familie „Rempeln &
 * Runterschubsen“): Figuren laufen und werden zusätzlich gestoßen (`vx`/`vz` klingt ab), prallen
 * wie Kugeln voneinander ab, merken sich, wer sie zuletzt gestoßen hat, und sind nach einem Sturz
 * eine Weile draußen. Wann jemand fällt, was ein Stoß wert ist und wer stoßen darf, entscheidet
 * das Spiel.
 */
import type { Slot } from '@chaos-party/minigame-sdk';
import { headingOf, type Point } from './geometry.ts';
import { createWalker, isMoving, isStunned, type SlidingWalker } from './movement.ts';

/** Figur, die gestoßen werden und herunterfallen kann; `vx`/`vz` ist der Schwung. */
export interface Shover extends SlidingWalker {
  readonly slot: Slot;
  pushedBy: Slot | null;
  pushedAt: number;
  /** Letzter Sturz und Ende der Auszeit (Spielzeit in s); `outUntil` 0 = nie gefallen. */
  outAt: number;
  outUntil: number;
  /** Schonzeit, z. B. nach der Rückkehr. */
  safeUntil: number;
}

export function createShover(slot: Slot, x: number, z: number, heading = 0): Shover {
  const fresh = { vx: 0, vz: 0, pushedBy: null, pushedAt: 0, outAt: 0, outUntil: 0, safeUntil: 0 };
  return { slot, ...createWalker(x, z, heading), ...fresh };
}

/** Draußen ist man, bis das Spiel `comeBack` ruft – nicht nur, bis die Auszeit abläuft. */
export function isOut(who: Shover): boolean {
  return who.outUntil > 0;
}

export function isSafe(who: Shover, now: number): boolean {
  return now < who.safeUntil;
}

/** Stoß in Richtung (`dx`, `dz`, beliebig lang) mit `speed`; `by` bekommt einen Sturz angerechnet. */
export function shove(
  who: Shover,
  dx: number,
  dz: number,
  speed: number,
  by: Slot | null,
  now: number,
): void {
  const length = Math.hypot(dx, dz) || 1;
  who.vx += (dx / length) * speed;
  who.vz += (dz / length) * speed;
  if (by !== null) blame(who, by, now);
}

/** Merkt sich den Schubser, ohne zu stoßen. */
export function blame(who: Shover, by: Slot, now: number): void {
  who.pushedBy = by;
  who.pushedAt = now;
}

/** Laufschritt plus Schwung; `friction` (1/s) lässt ihn abklingen. Benommen rutscht man nur. */
export function stepShover(
  who: Shover,
  dt: number,
  now: number,
  rules: { readonly speed: number; readonly friction: number },
): void {
  if (isOut(who)) return;
  const walk = isStunned(who, now) ? 0 : rules.speed;
  who.x += (who.stickX * walk + who.vx) * dt;
  who.z += (who.stickY * walk + who.vz) * dt;
  const keep = Math.exp(-rules.friction * dt);
  who.vx *= keep;
  who.vz *= keep;
  if (walk > 0 && isMoving(who)) who.heading = headingOf(who.stickX, who.stickY);
}

/** Rundes Ding mit Schwung (Figur, Kegel, Ente). */
export interface Puck {
  x: number;
  z: number;
  vx: number;
  vz: number;
}

export interface PuckHit<T extends Puck> {
  readonly a: T;
  readonly b: T;
  /** Tempo, mit dem sich beide vor dem Aufprall näherten, und der Anteil von `a` und `b` daran. */
  readonly speed: number;
  readonly fromA: number;
  readonly fromB: number;
}

/**
 * Prall zwischen gleich schweren runden Dingen: auseinanderschieben und den Schwung entlang der
 * Verbindung tauschen (`bounce` 1 = voll elastisch, 0 = beide gleich schnell). Feste Reihenfolge
 * der Paare. Liefert jede Berührung, bei der sich beide aufeinander zu bewegten.
 */
export function bouncePucks<T extends Puck>(
  pucks: readonly T[],
  reach: number,
  bounce: number,
): PuckHit<T>[] {
  const hits: PuckHit<T>[] = [];
  for (const [i, a] of pucks.entries()) {
    for (const b of pucks.slice(i + 1)) {
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const gap = Math.hypot(dx, dz);
      if (gap >= reach) continue;
      const [nx, nz] = gap < 1e-6 ? [1, 0] : [dx / gap, dz / gap];
      const push = (reach - gap) / 2;
      a.x -= nx * push;
      a.z -= nz * push;
      b.x += nx * push;
      b.z += nz * push;
      const fromA = a.vx * nx + a.vz * nz;
      const fromB = -(b.vx * nx + b.vz * nz);
      const speed = fromA + fromB;
      if (speed <= 0) continue;
      const swap = (speed * (1 + bounce)) / 2;
      a.vx -= nx * swap;
      a.vz -= nz * swap;
      b.vx += nx * swap;
      b.vz += nz * swap;
      hits.push({ a, b, speed, fromA, fromB });
    }
  }
  return hits;
}

/** Hinuntergefallen: Schwung weg, `outS` draußen. Liefert, wem der Sturz angerechnet wird. */
export function fallOut(who: Shover, now: number, outS: number, creditS: number): Slot | null {
  const by = who.pushedBy !== null && now - who.pushedAt <= creditS ? who.pushedBy : null;
  Object.assign(who, { vx: 0, vz: 0, pushedBy: null, outAt: now, outUntil: now + outS });
  Object.assign(who, { stunUntil: 0, dashUntil: 0 });
  return by;
}

/** Zurück ins Spiel an `at`, danach `graceS` geschützt. Ruft das Spiel nach Ablauf der Auszeit. */
export function comeBack(who: Shover, at: Point, now: number, graceS: number): void {
  Object.assign(who, { x: at.x, z: at.z, vx: 0, vz: 0, outUntil: 0, safeUntil: now + graceS });
}

/** Wer gefallen ist und jetzt zurück darf. */
export function returners<T extends Shover>(shovers: readonly T[], now: number): T[] {
  return shovers.filter((who) => who.outUntil > 0 && now >= who.outUntil);
}

/** Höhe beim Fallen (0 an der Kante, dann immer schneller hinab bis `-depth`). */
export function fallHeight(who: Shover, now: number, depth: number): number {
  if (!isOut(who)) return 0;
  return -Math.min(depth, 9 * (now - who.outAt) ** 2);
}
