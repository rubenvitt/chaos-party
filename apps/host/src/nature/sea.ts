/**
 * Das Meer um die Insel (CHAOS-253): Wasserfläche bis zum Horizont, Brandung am Strand, dazu
 * ein paar ferne Inseln und Wolken, die den Horizont beleben. Alles prozedural.
 *
 * Alle Meshes heißen `meer…` und sind nur für den Browser-Host: Der Brett-Export für den
 * Apple-Host lässt sie weg (`isSeaMesh`), RealityKit kann die Wellen-Shader nicht übernehmen.
 */
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder.js';
import { CreateIcoSphere } from '@babylonjs/core/Meshes/Builders/icoSphereBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { BEACH_WIDTH, displace, SEA_LEVEL } from './geometry.ts';
import { seeded } from './noise.ts';
import { SEA_COLORS, waterMaterial, type SurfaceClock, type WaterColors } from './shaders.ts';
import type { Terrain } from './terrain.ts';

const PREFIX = 'meer';

/** Gehört das Mesh zum Meer (nicht in den Brett-Export)? */
export const isSeaMesh = (name: string): boolean => name.startsWith(PREFIX);

/** Ferne Inseln: Winkel (0 = rechts, π/2 = hinten), Abstand vom Inselrand, Größe. */
const ISLETS: readonly (readonly [angle: number, distance: number, size: number])[] = [
  [0.35, 48, 7],
  [0.95, 78, 13],
  [1.45, 105, 10],
  [1.95, 66, 8],
  [2.45, 92, 15],
  [2.95, 50, 6],
];

/** Wolken: Winkel, Abstand, Höhe, Größe. */
const CLOUDS: readonly (readonly [number, number, number, number])[] = [
  [0.45, 120, 30, 9],
  [0.95, 150, 44, 13],
  [1.4, 135, 27, 9],
  [1.75, 160, 48, 14],
  [2.2, 125, 32, 10],
  [2.75, 145, 40, 12],
];

export function buildSea(
  scene: Scene,
  terrain: Terrain,
  clock: SurfaceClock,
  radius: number,
  colors: WaterColors = SEA_COLORS,
): void {
  const { shape, baseY } = terrain;
  const level = baseY + SEA_LEVEL;
  const water = CreateGround(PREFIX, { width: radius * 2, height: radius * 2 }, scene);
  water.position.set(shape.centerX, level, shape.centerZ);
  water.material = waterMaterial(scene, PREFIX, clock, {
    colors,
    shore: { shape, offset: BEACH_WIDTH },
  });
  water.receiveShadows = true;
  water.isPickable = false;
  water.freezeWorldMatrix();

  const rnd = seeded(253);
  const plain = (name: string, hex: string, glow = 0): PBRMaterial => {
    const mat = new PBRMaterial(`${PREFIX}-${name}`, scene);
    const color = Color3.FromHexString(hex);
    mat.albedoColor = color.toLinearSpace();
    if (glow > 0) mat.emissiveColor = color.scale(glow);
    mat.metallic = 0;
    mat.roughness = 1;
    return mat;
  };
  const merge = (parts: Mesh[], name: string, material: PBRMaterial): void => {
    const mesh = Mesh.MergeMeshes(parts, true, true);
    if (!mesh) return;
    mesh.name = `${PREFIX}-${name}`;
    mesh.material = material;
    mesh.isPickable = false;
    mesh.freezeWorldMatrix();
  };
  const outer = Math.max(shape.halfX, shape.halfZ);

  const hills: Mesh[] = [];
  const shores: Mesh[] = [];
  for (const [angle, distance, size] of ISLETS) {
    const r = outer + distance;
    const x = shape.centerX + Math.cos(angle) * r;
    const z = shape.centerZ + Math.sin(angle) * r;
    const shore = CreateIcoSphere('ufer', { radius: size * 1.25, subdivisions: 4 }, scene);
    shore.scaling.y = 0.07;
    shore.position.set(x, level, z);
    shores.push(shore);
    for (let i = 0; i < 3; i++) {
      const s = size * (0.85 - i * 0.18);
      const hill = CreateIcoSphere('huegel', { radius: s, subdivisions: 5, flat: false }, scene);
      displace(hill, s * 0.16, 1.6 / s, rnd() * 60);
      hill.scaling.y = 0.55 + rnd() * 0.35;
      hill.position.set(x + (i - 1) * size * 0.6, level - s * 0.08, z + (rnd() - 0.5) * size * 0.5);
      hills.push(hill);
    }
  }
  merge(hills, 'huegel', plain('huegel', '#6ba653'));
  merge(shores, 'ufer', plain('ufer', '#f0dcae'));

  const puffs: Mesh[] = [];
  for (const [angle, distance, height, size] of CLOUDS) {
    const r = outer + distance;
    const center = new Vector3(
      shape.centerX + Math.cos(angle) * r,
      level + height,
      shape.centerZ + Math.sin(angle) * r,
    );
    for (let i = 0; i < 6; i++) {
      const k = (i - 2.5) / 2.5;
      const s = size * (0.62 - 0.3 * Math.abs(k)) * (0.85 + rnd() * 0.35);
      const puff = CreateIcoSphere('wolke', { radius: s, subdivisions: 4, flat: false }, scene);
      displace(puff, s * 0.1, 2 / s, rnd() * 60);
      puff.scaling.y = 0.78;
      // Entlang der Blickrichtung quer verteilt, unten flach.
      puff.position.set(
        center.x + Math.sin(angle) * k * size * 1.25,
        center.y + s * 0.45,
        center.z - Math.cos(angle) * k * size * 1.25,
      );
      puffs.push(puff);
    }
  }
  const cloud = plain('wolken', '#ffffff', 0.12);
  cloud.fogEnabled = false;
  merge(puffs, 'wolken', cloud);
}
