/**
 * Requisiten aus Grundkörpern als Teile-Tabelle (aus Bienenstock-Honig herausgelöst, CHAOS-240):
 * eine Zeile je Kasten, Zylinder, Kugel oder Ring statt fünf (Prettier) je Mesh. Aufstellen:
 * `buildProp` und `placeProp` in `props.ts`.
 */
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js';
import { CreateDisc } from '@babylonjs/core/Meshes/Builders/discBuilder.js';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.js';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { PropTint } from '@chaos-party/minigame-sdk/babylon';
import type { MinigameStage, PropFallbackParts, StageMaterialOptions } from './stage.ts';

/** Farbe eines Teils, die durch `slotColor` ersetzt wird; solche Teile sind der `akzent`. */
export const SLOT_COLOR = 'slot';
/** Farbe eines Teils, die durch `stateColor` ersetzt wird; solche Teile sind der `zustand`. */
export const STATE_COLOR = 'zustand';

export interface PropPartOptions extends StageMaterialOptions {
  /** Skalierung des Teils (x, y, z; fehlende wie x). */
  readonly scale?: readonly number[];
  /** Drehung des Teils (x, y, z in Radiant). */
  readonly rot?: readonly number[];
  /** Feinheit runder Teile (Unterteilungen; fehlt = Standard von Babylon). */
  readonly detail?: number;
  /**
   * Teil vertritt dieses Laufzeit-Material (`StageProp.tint`). `SLOT_COLOR` heißt schon `akzent`,
   * `STATE_COLOR` schon `zustand`.
   */
  readonly tint?: PropTint;
}

/**
 * Ein Teil: Form, Maße, Farbe (oder `SLOT_COLOR`/`STATE_COLOR`), Lage im Requisit, Material.
 * Maße: `box` Breite/Höhe/Tiefe, `cyl` Durchmesser oben/unten/Höhe, `ball` Durchmesser x/y/z,
 * `ring` Durchmesser/Dicke (liegt flach), `disc` Durchmesser (liegt flach, Schatten und Marken
 * am Boden); fehlende Werte wie der erste.
 */
export type PropPart = readonly [
  shape: 'box' | 'cyl' | 'ball' | 'ring' | 'disc',
  size: readonly number[],
  color: string,
  at?: readonly number[],
  options?: PropPartOptions,
];

/** Maße und Skalierung: fehlende Werte wie der erste (`[0.4]` = Würfel bzw. Kugel). */
const triple = (values: readonly number[]) => {
  const [a = 1, b = a, c = a] = values;
  return [a, b, c] as const;
};

/**
 * Teile als Kinder von `parent` (Namen `<präfix>-<name>-<key>-<n>`, Reihenfolge der Tabelle).
 * Liefert die Teile je Laufzeit-Material (für `stage.prop`-Rückfälle).
 */
export function buildParts(
  stage: MinigameStage,
  parent: TransformNode,
  parts: readonly PropPart[],
  name: string,
  key: string | number,
  slotColor?: string,
  stateColor?: string,
): PropFallbackParts {
  const tints: Partial<Record<PropTint, Mesh[]>> = {};
  for (const [index, [shape, size, hex, at, partOptions = {}]] of parts.entries()) {
    const { scale, rot, detail, tint, ...material } = partOptions;
    const mesh = createPart(stage, stage.name(name, key, index), shape, size, detail);
    const color = hex === SLOT_COLOR ? slotColor : hex === STATE_COLOR ? stateColor : hex;
    const part = stage.add(mesh, color ?? hex, { ...material, parent });
    const [x = 0, y = 0, z = 0] = at ?? [];
    part.position.set(x, y, z);
    if (rot) part.rotation.set(rot[0] ?? 0, rot[1] ?? 0, rot[2] ?? 0);
    if (scale) part.scaling.set(...triple(scale));
    const group =
      tint ?? (hex === SLOT_COLOR ? 'akzent' : hex === STATE_COLOR ? 'zustand' : undefined);
    if (group) (tints[group] ??= []).push(part);
  }
  return tints;
}

function createPart(
  { scene }: MinigameStage,
  name: string,
  shape: PropPart[0],
  size: readonly number[],
  detail?: number,
): Mesh {
  const [a, b, c] = triple(size);
  const tessellation = detail === undefined ? {} : { tessellation: detail };
  switch (shape) {
    case 'box':
      return CreateBox(name, { width: a, height: b, depth: c }, scene);
    case 'cyl':
      return CreateCylinder(
        name,
        { diameterTop: a, diameterBottom: b, height: c, ...tessellation },
        scene,
      );
    case 'ball': {
      const segments = detail === undefined ? {} : { segments: detail };
      return CreateSphere(name, { diameterX: a, diameterY: b, diameterZ: c, ...segments }, scene);
    }
    case 'disc': {
      const disc = CreateDisc(name, { radius: a / 2, ...tessellation }, scene);
      // Die Scheibe entsteht stehend; gelegt, damit `rot` wie bei allen Teilen vom Boden ausgeht.
      disc.rotation.x = Math.PI / 2;
      disc.bakeCurrentTransformIntoVertices();
      return disc;
    }
    case 'ring':
      return CreateTorus(name, { diameter: a, thickness: b, ...tessellation }, scene);
  }
}
