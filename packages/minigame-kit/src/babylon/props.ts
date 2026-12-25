/**
 * Requisiten aufstellen: `buildProp` baut ein eigenes Requisit aus Teilen als Rollen-Knoten,
 * `placeProp` stellt ein Katalog-Requisit (`stage.prop`, CHAOS-237) mit seinen Grundkörpern aus
 * `PROP_PARTS` als Rückfall auf. Was ein Requisit tut, steuert das Spiel.
 */
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { buildParts, type PropPart } from './parts.ts';
import { NodePool } from './pool.ts';
import { PROP_PARTS, type PropPartsId } from './propParts.ts';
import type { MinigameStage, PropFallbackParts, StageProp } from './stage.ts';

export interface PropOptions {
  readonly x?: number;
  readonly y?: number;
  readonly z?: number;
  /** Ersetzt `SLOT_COLOR` in den Teilen. */
  readonly slotColor?: string;
  /** Ersetzt `STATE_COLOR` in den Teilen. */
  readonly stateColor?: string;
  readonly parent?: TransformNode;
  /** Gleichmäßige Skalierung des ganzen Requisits. */
  readonly scale?: number;
  /** Drehung um y (Radiant); Math.PI zeigt die Vorderseite (+Z) eines Katalog-Requisits. */
  readonly turn?: number;
  /** Anfangs ausgeblendet (`setEnabled(false)`), das Spiel blendet es ein. */
  readonly hidden?: boolean;
}

/** Rückfall für `stage.prop(id, { fallback })`: die Teile unter der Wurzel des Requisits. */
export function fallbackParts(
  stage: MinigameStage,
  name: string,
  parts: readonly PropPart[],
  key: string | number,
  slotColor?: string,
  stateColor?: string,
): (root: TransformNode) => PropFallbackParts {
  return (root) => buildParts(stage, root, parts, name, key, slotColor, stateColor);
}

/**
 * Eigenes Requisit (nicht im Katalog) als Rollen-Knoten `role` mit Schlüssel `key` bei
 * (x, y, z), Teile als Kinder. Liefert den Knoten; die Teile sind `getChildMeshes()` in
 * Tabellenreihenfolge.
 */
export function buildProp(
  stage: MinigameStage,
  role: string,
  parts: readonly PropPart[],
  key: string | number,
  options: PropOptions = {},
): TransformNode {
  const node = stage.node(role, role, key);
  place(node, options);
  if (options.parent) node.parent = options.parent;
  buildParts(stage, node, parts, role, key, options.slotColor, options.stateColor);
  if (options.hidden) node.setEnabled(false);
  return node;
}

export interface PlacePropOptions extends PropOptions {
  /** Darstellungs-Rolle (fehlt = nur Bild) und Schlüssel, wie bei `stage.prop`. */
  readonly role?: string;
  readonly key?: string | number;
}

/**
 * Katalog-Requisit (`stage.prop`) mit Grundkörper-Rückfall aus `PROP_PARTS` aufstellen: Lage,
 * Drehung, Größe und Anfangsfarben in einem Zug. `slotColor` färbt `akzent`, `stateColor`
 * färbt `zustand`. Mit `parent` gelten Lage und Größe in dessen Koordinaten.
 */
export function placeProp(
  stage: MinigameStage,
  id: PropPartsId,
  options: PlacePropOptions = {},
): StageProp {
  const { role, key, parent, slotColor, stateColor } = options;
  const prop = stage.prop(id, {
    ...(role === undefined ? {} : { role }),
    ...(key === undefined ? {} : { key }),
    ...(parent === undefined ? {} : { parent }),
    ...(slotColor === undefined ? {} : { akzent: slotColor }),
    ...(stateColor === undefined ? {} : { zustand: stateColor }),
    fallback: fallbackParts(stage, id, PROP_PARTS[id], key ?? stage.count, slotColor, stateColor),
  });
  place(prop.root, options);
  if (options.hidden) prop.root.setEnabled(false);
  return prop;
}

function place(node: TransformNode, options: PropOptions): void {
  node.position.set(options.x ?? 0, options.y ?? 0, options.z ?? 0);
  if (options.turn !== undefined) node.rotation.y = options.turn;
  if (options.scale !== undefined) node.scaling.setAll(options.scale);
}

/**
 * Vorrat gleicher eigener Requisiten der Rolle `role`: `warm` Stück entstehen schon beim Aufbau,
 * damit im Lauf nichts ruckelt. Schlüssel im Vorrat ist die Nummer aus der Logik.
 */
export async function propPool(
  stage: MinigameStage,
  role: string,
  parts: readonly PropPart[],
  warm: number,
  options: PropOptions = {},
): Promise<NodePool<TransformNode>> {
  const pool = new NodePool(() => buildProp(stage, role, parts, stage.count, options));
  await pool.warm(stage, warm);
  return pool;
}

/**
 * Wie `propPool` für einfarbige Requisiten, die oft im Bild sind (Tatzen, Tritte): Jedes Stück ist
 * ein einziges Mesh statt eines je Teil, das spart Zeichenaufrufe. Alle Teile brauchen dasselbe
 * Material (`TypeError` sonst); einzeln bewegen oder färben lassen sie sich nicht mehr. `options`
 * gelten für jedes Stück (vor allem `slotColor`).
 */
export async function mergedPool(
  stage: MinigameStage,
  role: string,
  parts: readonly PropPart[],
  warm: number,
  options: PropOptions = {},
): Promise<NodePool<TransformNode>> {
  let first: Mesh | null = null;
  const pool = new NodePool(() => {
    const key = stage.count;
    // Das erste Stück wird gebaut, alle weiteren teilen sich dessen Geometrie: 96 Eicheln einzeln zu
    // bauen kostet auf dem Apple TV spürbar Ladezeit.
    const node = buildProp(stage, role, first ? [] : parts, key, options);
    if (first) {
      const copy = first.clone(stage.name(role, key), node);
      stage.track(copy);
      return node;
    }
    const meshes = node.getChildMeshes<Mesh>(true);
    const material = meshes[0]?.material ?? null;
    if (meshes.some((mesh) => mesh.material !== material)) {
      throw new TypeError(`${role}: Teile mit verschiedenem Material lassen sich nicht vereinen`);
    }
    const merged = Mesh.MergeMeshes(meshes, true, true);
    if (merged) {
      stage.track(merged);
      merged.name = stage.name(role, key);
      merged.material = material;
      merged.parent = node;
      first = merged;
    }
    return node;
  });
  await pool.warm(stage, warm);
  return pool;
}
