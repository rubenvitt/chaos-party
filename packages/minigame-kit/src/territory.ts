/**
 * Gebiet auf Feldern (rein, CHAOS-106): wem welches Feld gehört. Felder sind Nummern (`Raster`,
 * ein Ring, eine Liste von Laternen); was ein Feld wert ist und wie man es bekommt, bestimmt das
 * Spiel. Die Ansicht dazu ist `TerritoryView` in `./babylon` (Farbe **und** Slot-Symbol).
 */
import type { Slot } from '@chaos-party/minigame-sdk';

/** Besitzer eines Felds, `0` = frei. */
export type Owner = Slot | 0;

export class Territory {
  readonly owners: Owner[];
  /** Zählt bei jedem `claim` hoch, das etwas ändert: So merkt sich ein Spiel Ausgerechnetes. */
  revision = 0;

  constructor(readonly size: number) {
    this.owners = new Array<Owner>(size).fill(0);
  }

  at(index: number): Owner {
    return this.owners[index] ?? 0;
  }

  /** Feld nehmen (oder mit `0` freigeben); liefert, wem es vorher gehörte. */
  claim(index: number, owner: Owner): Owner {
    const before = this.at(index);
    if (index >= 0 && index < this.size && before !== owner) {
      this.owners[index] = owner;
      this.revision++;
    }
    return before;
  }

  /** Nimmt alle Felder; liefert, wie viele vorher nicht `owner` gehörten. */
  claimAll(indices: readonly number[], owner: Owner): number {
    return indices.filter((index) => this.claim(index, owner) !== owner).length;
  }

  count(owner: Owner): number {
    let count = 0;
    for (const held of this.owners) if (held === owner) count++;
    return count;
  }

  /** Größtes zusammenhängendes Gebiet von `owner` (`neighbors` z. B. `Raster.neighbors`). */
  largestPatch(owner: Slot, neighbors: (index: number) => readonly number[]): number[] {
    const seen = new Set<number>();
    let largest: number[] = [];
    for (let start = 0; start < this.size; start++) {
      if (this.owners[start] !== owner || seen.has(start)) continue;
      seen.add(start);
      const patch = [start];
      // `patch` wächst, während die Schleife läuft: Breitensuche ohne zweite Liste.
      for (const index of patch) {
        for (const next of neighbors(index)) {
          if (this.owners[next] !== owner || seen.has(next)) continue;
          seen.add(next);
          patch.push(next);
        }
      }
      if (patch.length > largest.length) largest = patch;
    }
    return largest;
  }
}
