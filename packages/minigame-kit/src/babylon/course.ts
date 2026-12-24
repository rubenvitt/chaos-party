/**
 * Mitfahrende Sicht auf eine Strecke (CHAOS-102, ADR-021 Nachtrag 13). Die Kamera steht, die
 * Strecke zieht vorbei (z bzw. y relativ zur Bildmitte).
 *
 * - Eigene Bahnen (`LaneView`): Jede Bahn rollt für sich, Abstände sind gestaucht. Alle vier sehen
 *   gleich weit voraus, auch wer weit hinten liegt.
 * - Gemeinsame Strecke (`GroupView`): eine Bildmitte für alle, dazu gehört `pullAlong` in der Logik.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Slot } from '@chaos-party/minigame-sdk';
import { squeeze, type Racer } from '../course.ts';
import type { PropPart } from './parts.ts';

/** Anteil, um den eine gezeigte Größe je Bild nachzieht; `rate` je Sekunde. */
const follow = (dt: number, rate: number, jump: boolean) => (jump ? 1 : Math.min(1, dt * rate));

export class LaneView {
  private readonly shown = new Map<Slot, { distance: number; offset: number }>();

  /** `reach`: So weit rückt man im Bild höchstens vor oder hinter die Mitte (m). */
  constructor(private readonly reach: number) {}

  update(racers: readonly Racer[], dt: number, jump: boolean): void {
    const mean = racers.reduce((sum, { distance }) => sum + distance, 0) / racers.length;
    for (const { distance, slot } of racers) {
      const want = squeeze(distance - mean, this.reach);
      const old = this.shown.get(slot);
      if (!old || jump) {
        this.shown.set(slot, { distance, offset: want });
        continue;
      }
      old.distance += (distance - old.distance) * follow(dt, 14, false);
      old.offset += (want - old.offset) * follow(dt, 3, false);
    }
  }

  /** Wo die Figur im Bild steht. */
  at(slot: Slot): number {
    return this.shown.get(slot)?.offset ?? 0;
  }

  /** Wo eine Stelle der Strecke auf der Bahn dieses Platzes im Bild liegt. */
  place(slot: Slot, distance: number): number {
    const lane = this.shown.get(slot);
    return lane ? distance - lane.distance + lane.offset : distance;
  }
}

export class GroupView {
  /** Stelle der Strecke in der Bildmitte. */
  anchor = 0;

  /** `ahead`: So weit liegt die Bildmitte vor dem Feld, höchstens aber `lead` hinter dem Ersten. */
  constructor(private readonly options: { readonly ahead: number; readonly lead: number }) {}

  update(racers: readonly Racer[], dt: number, jump: boolean): void {
    const mean = racers.reduce((sum, { distance }) => sum + distance, 0) / racers.length;
    const first = Math.max(...racers.map(({ distance }) => distance));
    const want = Math.max(mean + this.options.ahead, first - this.options.lead);
    this.anchor += (want - this.anchor) * follow(dt, 3, jump);
  }

  place(distance: number): number {
    return distance - this.anchor;
  }
}

/** Setzt ein Stück Strecke ins Bild; außerhalb von `near` bis `far` ist es ausgeblendet. */
export function showAt(node: TransformNode, z: number, near: number, far: number): boolean {
  const visible = z >= near && z <= far;
  node.setEnabled(visible);
  if (visible) node.position.z = z;
  return visible;
}

/** Zielbogen über die ganze Strecke: kariertes Banner auf zwei Pfosten (`width` und Höhe in m). */
export function goalArch(width: number, height: number, posts = '#e0233d'): readonly PropPart[] {
  const lack = { finish: 'lack', detail: 14 } as const;
  const count = Math.round(width / 1.4);
  return [
    ['box', [width, 0.8, 0.16], '#ffffff', [0, height, 0], lack],
    ...Array.from({ length: count }, (_, n): PropPart => {
      const at = [(n - (count - 1) / 2) * 1.4, height + (n % 2 ? 0.2 : -0.2), 0];
      return ['box', [0.7, 0.4, 0.18], '#1d1410', at];
    }),
    ...[-1, 1].map((side): PropPart => {
      const at = [(side * width) / 2, (height + 0.4) / 2, 0];
      return ['cyl', [0.24, 0.3, height + 0.4], posts, at, lack];
    }),
  ];
}

/** Karierte Ziellinie am Boden einer Bahn. */
export function goalLine(width: number): readonly PropPart[] {
  return [
    ['box', [width, 0.05, 0.9], '#ffffff', [0, 0.06, 0]],
    ...Array.from({ length: 6 }, (_, n): PropPart => {
      const at = [((n - 2.5) * width) / 6, 0.07, n % 2 ? 0.22 : -0.22];
      return ['box', [width / 6, 0.06, 0.42], '#1d1410', at];
    }),
  ];
}
