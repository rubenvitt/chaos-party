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

  /** Feld `dx` Spalten und `dz` Zeilen weiter; `null` außerhalb. */
  step(index: number, dx: number, dz: number): number | null {
    const col = (index % this.cols) + dx;
    const row = Math.floor(index / this.cols) + dz;
    if (col < 0 || row < 0 || col >= this.cols || row >= this.rows) return null;
    return row * this.cols + col;
  }

  /** Die bis zu vier Nachbarn mit gemeinsamer Kante (Pfeilfunktion: als Rückruf brauchbar). */
  readonly neighbors = (index: number): number[] =>
    (
      [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ] as const
    )
      .map(([dx, dz]) => this.step(index, dx, dz))
      .filter((next) => next !== null);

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
    const { cols, rows } = this;
    const out: number[] = [];
    // Nur der Ausschnitt um den Kreis: Bots fragen das viele Male je Entscheidung.
    const lastRow = Math.min(rows - 1, Math.floor(z + radius + rows / 2));
    const lastCol = Math.min(cols - 1, Math.floor(x + radius + cols / 2));
    for (let row = Math.max(0, Math.floor(z - radius + rows / 2)); row <= lastRow; row++) {
      const dz = row - rows / 2 + 0.5 - z;
      for (let col = Math.max(0, Math.floor(x - radius + cols / 2)); col <= lastCol; col++) {
        if (Math.hypot(col - cols / 2 + 0.5 - x, dz) <= radius) out.push(row * cols + col);
      }
    }
    return out;
  }
}

/** Wie viele Felder gehören `owner`? */
export function countOwned<T>(cells: readonly T[], owner: T): number {
  return cells.filter((cell) => cell === owner).length;
}
