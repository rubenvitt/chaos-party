/**
 * Umkippende Teile eines Stapels (CHAOS-101): Die Logik kennt sie nicht mehr, im Bild purzeln sie
 * noch zur Seite und verschwinden. Woher die Knoten kommen und wohin sie zurückgehen, weiß das
 * Spiel.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';

export interface Tumbling {
  readonly node: TransformNode;
  /** Kippt nach links (−1) oder rechts (1). */
  readonly side: 1 | -1;
  /** Gibt den Knoten zurück (z. B. `pool.release`). */
  readonly done: () => void;
}

const FALL_S = 1.1;
const GRAVITY = 11;

export class TumbleView {
  private readonly items: (Tumbling & { age: number; vy: number })[] = [];

  add(item: Tumbling): void {
    this.items.push({ ...item, age: 0, vy: 1.2 });
  }

  step(dt: number): void {
    for (const item of this.items) {
      const { node, side } = item;
      item.age += dt;
      item.vy -= GRAVITY * dt;
      node.position.x += side * 1.9 * dt;
      node.position.y = Math.max(-1, node.position.y + item.vy * dt);
      node.rotation.z -= side * 3.4 * dt;
      if (item.age < FALL_S) continue;
      node.rotation.z = 0;
      item.done();
    }
    for (let n = this.items.length - 1; n >= 0; n--) {
      if ((this.items[n]?.age ?? 0) >= FALL_S) this.items.splice(n, 1);
    }
  }
}
