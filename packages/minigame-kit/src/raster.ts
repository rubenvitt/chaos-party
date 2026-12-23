/**
 * Raster für Spiele mit Feldern (rein, aus Matschmaler herausgelöst, CHAOS-245): Felder von 1 × 1
 * um die Mitte der Spielfläche. Ein Feld ist eine Nummer (Zeile × Spalten + Spalte); was darauf
 * liegt (Besitzer, Wasser, Mine), führt das Spiel in seinem eigenen Array.
 */
import type { Point } from './geometry.ts';

export class Raster {
  /** Anzahl der Felder. */
  readonly size: number;

  constructor(
    readonly cols: number,
    readonly rows: number,
  ) {
    this.size = cols * rows;
  }

  /** Mitte eines Felds. */
  center(index: number): { x: number; z: number } {
    const { cols, rows } = this;
    return { x: (index % cols) - cols / 2 + 0.5, z: Math.floor(index / cols) - rows / 2 + 0.5 };
  }

  /** Feld unter einem Punkt; außerhalb das nächste Randfeld. */
  at(x: number, z: number): number {
    const { cols, rows } = this;
    const col = Math.max(0, Math.min(cols - 1, Math.floor(x + cols / 2)));
    const row = Math.max(0, Math.min(rows - 1, Math.floor(z + rows / 2)));
    return row * cols + col;
  }

  /** Felder, deren Mitte `accept` erfüllt (z. B. in einer Gefahrenzone liegt). */
  where(accept: (center: Point) => boolean): number[] {
    const out: number[] = [];
    for (let index = 0; index < this.size; index++) {
      if (accept(this.center(index))) out.push(index);
    }
    return out;
  }

  /** Felder, deren Mitte höchstens `radius` von (x, z) entfernt liegt. */
  within(x: number, z: number, radius: number): number[] {
    return this.where((center) => Math.hypot(center.x - x, center.z - z) <= radius);
  }
}

/** Wie viele Felder gehören `owner`? */
export function countOwned<T>(cells: readonly T[], owner: T): number {
  return cells.filter((cell) => cell === owner).length;
}
