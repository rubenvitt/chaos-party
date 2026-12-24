/**
 * Zielkreuz in Slot-Farbe (CHAOS-100): dunkel umrandeter Ring mit Mittelpunkt und einem weißen
 * Schild mit dem Slot-Symbol. Das Schild sitzt je Slot an einer **anderen Ecke** und jedes Kreuz
 * liegt etwas vor dem vorigen: Auch wenn alle vier auf denselben Fleck zielen, bleiben am
 * Fernseher vier Farben und vier Symbole zu sehen. Rolle `zielkreuz`, Schlüssel = Slot.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Slot } from '@chaos-party/minigame-sdk';
import type { MinigamePlayer } from '@chaos-party/minigame-sdk/babylon';
import { symbolMesh } from './badges.ts';
import { SLOT_COLOR, type PropPart } from './parts.ts';
import { buildProp } from './props.ts';
import type { MinigameStage } from './stage.ts';

/** Ecke des Schilds je Slot (Richtung auf dem Bildschirm). */
export const CROSSHAIR_CORNERS: Readonly<Record<Slot, readonly [number, number]>> = {
  1: [-1, 1],
  2: [1, 1],
  3: [1, -1],
  4: [-1, -1],
};
/** Halber Durchmesser des Schilds und Abstand seiner Mitte vom Zielpunkt je Achse. */
export const CROSSHAIR_PLATE = 0.34;
export const CROSSHAIR_OFFSET = 0.62;
/** Tiefenabstand zweier Kreuze, damit sie sich nicht durchdringen. */
const LAYER = 0.07;

const UP = Math.PI / 2;
const DARK = '#2b2426';
const PLATE = { emissive: 0.7, detail: 20, rot: [UP] } as const;

export interface SlotPlateOptions {
  readonly parent?: TransformNode;
  readonly x?: number;
  readonly y?: number;
  readonly z?: number;
  /** Halber Durchmesser (Standard 0,34). */
  readonly radius?: number;
  /** Liegt auf dem Boden (Blick von oben) statt vor einer Wand. */
  readonly flat?: boolean;
  /** Dunkler Rand (Standard ja); auf dunklem Grund entbehrlich, spart Zeichenaufrufe. */
  readonly rim?: boolean;
}

/**
 * Kleines weißes Schild mit Slot-Symbol und dunklem Rand für Dinge, die jemandem gehören (Beet,
 * Hund, Ziel). Rolle `slotschild`; `key` nur, wenn es mehrere je Slot gibt.
 */
export function buildSlotPlate(
  stage: MinigameStage,
  player: MinigamePlayer,
  options: SlotPlateOptions = {},
  key: string | number = player.slot,
): TransformNode {
  const { radius = CROSSHAIR_PLATE, x = 0, y = 0, z = 0 } = options;
  const rim = radius * 2.3;
  const edge: PropPart = ['cyl', [rim, rim, 0.04], DARK, [0, 0, 0.03], { detail: 20, rot: [UP] }];
  const node = buildProp(
    stage,
    'slotschild',
    [
      ...(options.rim === false ? [] : [edge]),
      ['cyl', [radius * 2, radius * 2, 0.04], '#ffffff', [0, 0, 0], PLATE],
    ],
    key,
    { x, y, z, ...(options.parent ? { parent: options.parent } : {}) },
  );
  const mark = symbolMesh(
    stage.scene,
    stage.name('schildsymbol', key),
    player.symbol,
    radius * 0.74,
  );
  stage.add(mark, player.color, { emissive: 0.3, parent: node }).position.z = -0.03;
  if (mark.material) mark.material.backFaceCulling = false;
  if (options.flat) node.rotation.x = UP;
  return node;
}

export interface CrosshairOptions {
  /** Liegt auf dem Boden (Blick von oben) statt vor einer Wand. */
  readonly flat?: boolean;
  /** Durchmesser des Rings (Standard 1,1). */
  readonly size?: number;
  readonly scale?: number;
}

/** Baut das Zielkreuz; Position setzt das Spiel an `position` der Wurzel. */
export function buildCrosshair(
  stage: MinigameStage,
  player: MinigamePlayer,
  options: CrosshairOptions = {},
): TransformNode {
  const { slot, color } = player;
  const size = options.size ?? 1.1;
  const [sideX, sideY] = CROSSHAIR_CORNERS[slot];
  const front = -LAYER * slot;
  const glow = { emissive: 0.55, detail: 28, rot: [UP] } as const;
  const parts: readonly PropPart[] = [
    ['ring', [size, 0.24], DARK, [0, 0, front + 0.05], { detail: 28, rot: [UP] }],
    ['ring', [size, 0.14], SLOT_COLOR, [0, 0, front - 0.04], glow],
    ['ball', [0.2, 0.2, 0.1], SLOT_COLOR, [0, 0, front], { emissive: 0.7, detail: 8 }],
  ];
  const node = buildProp(stage, 'zielkreuz', parts, slot, { slotColor: color });
  buildSlotPlate(
    stage,
    player,
    { parent: node, x: sideX * CROSSHAIR_OFFSET, y: sideY * CROSSHAIR_OFFSET, z: front - 0.07 },
    `ziel-${String(slot)}`,
  );
  // Auf dem Boden zeigt die Vorderseite nach oben, „oben“ auf dem Schild nach hinten (+z).
  if (options.flat) node.rotation.x = UP;
  if (options.scale !== undefined) node.scaling.setAll(options.scale);
  return node;
}
