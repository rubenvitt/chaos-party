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
  /**
   * Teile mit demselben Material zu einem Mesh vereinen: weniger Zeichenaufrufe für alles, was als
   * Ganzes bewegt wird. Einzelne Teile lassen sich danach nicht mehr ansprechen (CHAOS-109).
   */
  readonly compact?: boolean;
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
  buildParts(stage, node, parts, role, key, options.slotColor, options.stateColor);
  // Vor dem Aufstellen: `MergeMeshes` rechnet in Weltkoordinaten, der Knoten steht noch im Ursprung.
  if (options.compact) compact(stage, node, stage.name(role, key));
  place(node, options);
  if (options.parent) node.parent = options.parent;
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

function compact(stage: MinigameStage, node: TransformNode, name: string): void {
  const groups = new Map<Mesh['material'], Mesh[]>();
  for (const mesh of node.getChildMeshes<Mesh>(true)) {
    groups.set(mesh.material, [...(groups.get(mesh.material) ?? []), mesh]);
  }
  for (const [material, meshes] of groups) {
    const merged = meshes.length > 1 ? Mesh.MergeMeshes(meshes, true, true) : null;
    if (!merged) continue;
    stage.track(merged);
    merged.name = name;
    merged.material = material;
    merged.parent = node;
  }
}

/**
 * Wie `propPool` für Requisiten, die oft im Bild sind: je Material ein Mesh statt eines je Teil
 * (`compact`), und alle Stücke teilen sich die Geometrie des ersten. 96 Eicheln einzeln zu bauen
 * kostet auf dem Apple TV spürbar Ladezeit.
 */
export async function compactPool(
  stage: MinigameStage,
  role: string,
  parts: readonly PropPart[],
  warm: number,
  options: PropOptions = {},
): Promise<NodePool<TransformNode>> {
  let first: readonly Mesh[] | null = null;
  const pool = new NodePool(() => {
    const key = stage.count;
    const node = buildProp(stage, role, first ? [] : parts, key, { ...options, compact: true });
    if (first) for (const mesh of first) stage.track(mesh.clone(stage.name(role, key), node));
    else first = node.getChildMeshes<Mesh>(true);
    return node;
  });
  await pool.warm(stage, warm);
  return pool;
}

/**
 * `compactPool` für einfarbige Requisiten (Tatzen, Tritte): Jedes Stück ist genau ein Mesh. Alle
 * Teile brauchen dasselbe Material (`TypeError` sonst). `options` gelten für jedes Stück (vor allem
 * `slotColor`).
 */
export async function mergedPool(
  stage: MinigameStage,
  role: string,
  parts: readonly PropPart[],
  warm: number,
  options: PropOptions = {},
): Promise<NodePool<TransformNode>> {
  const looks = parts.map(([, , color, , look]) => {
    const { alpha, emissive, finish, translucency } = look ?? {};
    return JSON.stringify([color, alpha, emissive, finish, translucency]);
  });
  if (new Set(looks).size > 1) {
    throw new TypeError(`${role}: Teile mit verschiedenem Material lassen sich nicht vereinen`);
  }
  return compactPool(stage, role, parts, warm, options);
}

/**
 * Spannt ein Requisit der Länge 1 (entlang z, Mitte im Ursprung) von `from` nach `to`: Seile,
 * Ketten, Leinen (CHAOS-112).
 */
export function spanBetween(
  node: TransformNode,
  from: { readonly x: number; readonly y: number; readonly z: number },
  to: { readonly x: number; readonly y: number; readonly z: number },
): void {
  const [dx, dy, dz] = [to.x - from.x, to.y - from.y, to.z - from.z];
  const flat = Math.hypot(dx, dz);
  node.position.set((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
  node.rotation.set(-Math.atan2(dy, flat), Math.atan2(dx, dz), 0);
  node.scaling.set(1, 1, Math.hypot(flat, dy) || 1e-3);
}
