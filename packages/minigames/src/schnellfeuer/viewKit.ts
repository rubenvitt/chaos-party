/**
 * Gemeinsames der Mikro-Ansichten (CHAOS-90, eigene Datei seit CHAOS-113): Bahnen, Maße und
 * die Schnittstelle, die `views.ts` und `views2.ts` erfüllen.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { MinigameStage } from '@chaos-party/minigame-kit/babylon';
import type { MinigamePlayer } from '@chaos-party/minigame-sdk/babylon';
import type { MicroGame } from './micro.ts';

/** Bahn einer Person: Mitte in x, die Gegenstände stehen um `z = PROP_Z`. */
export interface LaneSpot {
  readonly player: MinigamePlayer;
  readonly x: number;
}

/** Abstand der Gegenstände vor den Figuren (näher an der Kamera). */
export const PROP_Z = -1;
/** Halbe Breite/Tiefe des Feldes, in dem Hand, Fliege und Messer sich bewegen. */
export const FIELD_X = 0.95;
export const FIELD_Z = 0.9;

export interface MicroView {
  readonly root: TransformNode;
  /** Zustand des laufenden Mikro-Spiels zeigen (`null` = Bildwort, Ausgangslage). */
  sync(game: MicroGame | null, dt: number): void;
}

export type ViewBuilder = (stage: MinigameStage, lanes: readonly LaneSpot[]) => Promise<MicroView>;
