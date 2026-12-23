/**
 * Festschmuck der Lobby (CHAOS-253): zwei Holzpfosten mit Wimpelketten und Lichterkette hinter
 * den Figuren, dazu ein runder Sandplatz, auf dem die Reihe steht. Nur Kulisse aus
 * Grundkörpern: keine eigenen Dateien, keine Physik.
 */
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.js';
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { PLAYER_SLOTS as SLOT_STYLES } from '@chaos-party/protocol';
import { fbm } from '../nature/noise.ts';
import type { NatureMaterials } from '../nature/materials.ts';

const POST = { x: 5.4, z: 2.6, height: 4.9 } as const;
const PENNANT = { width: 0.42, height: 0.56 } as const;

/** Punkte einer durchhängenden Leine. */
function rope(from: Vector3, to: Vector3, sag: number, steps: number): Vector3[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const p = Vector3.Lerp(from, to, t);
    p.y -= sag * 4 * t * (1 - t);
    return p;
  });
}

/** Dreieckige Wimpel einer Farbe als ein Mesh, beidseitig sichtbar. */
function pennants(scene: Scene, name: string, tops: readonly Vector3[]): Mesh {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  for (const top of tops) {
    const first = positions.length / 3;
    const w = PENNANT.width / 2;
    positions.push(top.x - w, top.y, top.z, top.x + w, top.y, top.z);
    positions.push(top.x, top.y - PENNANT.height, top.z - 0.1);
    for (let i = 0; i < 3; i++) normals.push(0, 0.25, -0.97);
    indices.push(first, first + 1, first + 2, first, first + 2, first + 1);
  }
  const data = new VertexData();
  data.positions = positions;
  data.normals = normals;
  data.indices = indices;
  const mesh = new Mesh(name, scene);
  data.applyToMesh(mesh);
  return mesh;
}

/** Runder Festplatz aus Sand mit dunklerem Saum, Rand leicht unruhig. */
function plaza(scene: Scene, mats: NatureMaterials): void {
  for (const [name, radius, y, hex] of [
    ['fest-saum', 4.75, 0.012, '#b98f5c'],
    ['fest-platz', 4.55, 0.024, '#ecd09a'],
  ] as const) {
    const positions: number[] = [0, y, 0];
    const normals: number[] = [0, 1, 0];
    const indices: number[] = [];
    const steps = 72;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const r = radius + (fbm(Math.cos(a) * 3, 4, Math.sin(a) * 3) - 0.5) * 0.7;
      positions.push(Math.cos(a) * r * 1.15, y, Math.sin(a) * r * 0.82);
      normals.push(0, 1, 0);
      indices.push(0, 1 + i, 1 + ((i + 1) % steps));
    }
    const data = new VertexData();
    data.positions = positions;
    data.normals = normals;
    data.indices = indices;
    data.uvs = positions.flatMap((_, i) =>
      i % 3 === 0 ? [(positions[i] ?? 0) / 2, (positions[i + 2] ?? 0) / 2] : [],
    );
    const mesh = new Mesh(name, scene);
    data.applyToMesh(mesh);
    mesh.position.set(0, 0, -0.6);
    mesh.receiveShadows = true;
    mesh.material = mats.plain(hex, {
      roughness: 0.95,
      bumpFrom: 'brown_mud_rocks_01',
      bumpScale: 1,
    });
  }
}

export function buildParty(scene: Scene, mats: NatureMaterials): void {
  plaza(scene, mats);
  const wood = mats.textured('bark_brown_02', { u: 1, v: 3, tint: '#e6d2bc' });
  const tops: Vector3[] = [];
  for (const side of [-1, 1]) {
    const post = CreateCylinder(
      'fest-pfosten',
      { diameterTop: 0.2, diameterBottom: 0.3, height: POST.height, tessellation: 14 },
      scene,
    );
    post.position.set(side * POST.x, POST.height / 2, POST.z);
    post.material = wood;
    const knob = CreateSphere('fest-knauf', { diameter: 0.42, segments: 14 }, scene);
    knob.position.set(side * POST.x, POST.height + 0.12, POST.z);
    knob.material = mats.plain('#ffc83d', { roughness: 0.35, clearCoat: 0.6 });
    tops.push(new Vector3(side * POST.x, POST.height - 0.15, POST.z - 0.1));
  }
  const [left, right] = tops as [Vector3, Vector3];
  const drop = new Vector3(0, -0.75, 0);

  const byColor = new Map<string, Vector3[]>();
  const colors = [...Object.values(SLOT_STYLES).map((s) => s.color), '#ffc83d'];
  const line = rope(left, right, 0.9, 60);
  for (let i = 0; i < 17; i++) {
    const at = line[Math.round(((i + 0.8) / 17.6) * 60)] ?? left;
    const color = colors[i % colors.length] ?? '#ffc83d';
    byColor.set(color, [...(byColor.get(color) ?? []), at]);
  }
  for (const [color, at] of byColor) {
    pennants(scene, 'fest-wimpel', at).material = mats.plain(color, { roughness: 0.8, glow: 0.12 });
  }

  const lights = rope(left.add(drop), right.add(drop), 1.0, 60);
  const cord = mats.plain('#3b2a3f', { roughness: 0.9 });
  for (const path of [line, lights]) {
    CreateTube('fest-leine', { path, radius: 0.025, tessellation: 6 }, scene).material = cord;
  }
  const bulbs = Array.from({ length: 14 }, (_, i) => {
    const at = lights[Math.round(((i + 0.8) / 14.6) * 60)] ?? left;
    const bulb = CreateSphere('fest-birne', { diameter: 0.17, segments: 10 }, scene);
    bulb.position.set(at.x, at.y - 0.11, at.z);
    return bulb;
  });
  const chain = Mesh.MergeMeshes(bulbs, true);
  if (chain) {
    chain.name = 'fest-lichterkette';
    chain.material = mats.plain('#ffe9a8', { roughness: 0.4, glow: 1.6 });
  }
}
