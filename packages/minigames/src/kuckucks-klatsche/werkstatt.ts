/**
 * Ort der Kuckucks-Klatsche (CHAOS-266): die Werkbank eines Uhrmachers. Die Kuckucksuhr steht auf
 * der Bank, dahinter drehen sich riesige Zahnräder. Reine Kulisse aus Grundkörpern, je Farbe ein Mesh.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { buildProp, type MinigameStage, type PropPart } from '@chaos-party/minigame-kit/babylon';

const MATT = { finish: 'matt' } as const;
const LACK = { finish: 'lack' } as const;
const METALL = { finish: 'lack' } as const;
const range = (count: number) => Array.from({ length: count }, (_, n) => n);
const UP = Math.PI / 2;
const WALL_Z = 7.5;

const BENCH: readonly PropPart[] = [
  ...range(9).map((n): PropPart => {
    const color = n % 2 === 0 ? '#7d5a86' : '#89659a';
    return ['box', [46, 0.5, 2.3], color, [0, -0.4, n * 2.34 - 9], MATT];
  }),
];
const WALL: readonly PropPart[] = [
  ['box', [46, 18, 0.4], '#1f6f78', [0, 8, 0], MATT],
  ...range(12).map((n): PropPart => [
    'box',
    [1.5, 18, 0.1],
    '#2a828b',
    [n * 3.8 - 21, 8, -0.2],
    MATT,
  ]),
  ['box', [46, 1, 0.4], '#123f4a', [0, 0.4, -0.3], MATT],
];
/** Zahnrad in der x/y-Ebene, Radius 1. */
const gear = (color: string, dark: string, teeth: number): PropPart[] => [
  ['ring', [1.62, 0.36], color, [0, 0, 0], { ...METALL, rot: [UP, 0, 0], detail: 28 }],
  ['cyl', [0.5, 0.5, 0.3], dark, [0, 0, 0], { ...METALL, rot: [UP, 0, 0] }],
  ...range(3).map((n): PropPart => {
    return [
      'box',
      [1.6, 0.16, 0.14],
      color,
      [0, 0, 0],
      { ...METALL, rot: [0, 0, (n * Math.PI) / 3] },
    ];
  }),
  ...range(teeth).map((n): PropPart => {
    const angle = (n / teeth) * Math.PI * 2;
    const at = [Math.cos(angle) * 1.02, Math.sin(angle) * 1.02, 0];
    return ['box', [0.2, 0.22, 0.24], color, at, { ...METALL, rot: [0, 0, angle] }];
  }),
];
/** Lage (x, y), Radius, Drehtempo und Farben der Zahnräder. */
const GEARS = [
  { x: -9.6, y: 6.6, r: 2.7, speed: 0.35, color: '#ffc13d', dark: '#b9781f' },
  { x: -13.2, y: 3.4, r: 2, speed: -0.47, color: '#ff8552', dark: '#a8482a' },
  { x: 9.8, y: 6.9, r: 2.4, speed: -0.4, color: '#ffc13d', dark: '#b9781f' },
  { x: 13, y: 3.6, r: 2.3, speed: 0.42, color: '#f2f0e6', dark: '#8f8a7a' },
] as const;
/** Taschenuhr, an die Wand gelehnt. */
const WATCH: readonly PropPart[] = [
  ['cyl', [3.4, 3.4, 0.5], '#ffc13d', [0, 1.7, 0], { ...METALL, rot: [UP, 0, 0] }],
  ['cyl', [2.9, 2.9, 0.1], '#fff8e4', [0, 1.7, -0.3], { ...LACK, rot: [UP, 0, 0] }],
  ['box', [0.14, 1.1, 0.06], '#2b2d42', [0.3, 2.05, -0.4], { ...MATT, rot: [0, 0, -0.7] }],
  ['box', [0.18, 0.8, 0.06], '#2b2d42', [-0.2, 1.95, -0.4], { ...MATT, rot: [0, 0, 0.6] }],
  ['cyl', [0.5, 0.5, 0.5], '#ffc13d', [0, 3.6, 0], METALL],
  ['ring', [0.9, 0.16], '#ffc13d', [0, 4.2, 0], { ...METALL, rot: [UP, 0, 0] }],
];
const LAMP: readonly PropPart[] = [
  ['cyl', [2, 2.4, 0.4], '#e0433f', [0, 0.2, 0], LACK],
  ['cyl', [0.24, 0.24, 4.2], '#e0433f', [-0.5, 2.2, 0], { ...LACK, rot: [0, 0, 0.25] }],
  ['cyl', [0.24, 0.24, 2.6], '#e0433f', [-0.2, 4.9, 0], { ...LACK, rot: [0, 0, -0.95] }],
  ['cyl', [0.7, 2.3, 1.5], '#e0433f', [1.1, 5.2, 0], { ...LACK, rot: [0, 0, 0.5] }],
  ['ball', [1.3], '#fff2b8', [1.4, 4.6, 0], { ...MATT, emissive: 0.9 }],
];
const SCREW: readonly PropPart[] = [
  ['cyl', [1.3, 1.3, 0.4], '#cfd6de', [0, 0.5, 0.6], { ...METALL, rot: [UP, 0, 0] }],
  ['cyl', [0.6, 0.6, 1.6], '#b3bcc7', [0, 0.5, -0.3], { ...METALL, rot: [UP, 0, 0] }],
];

/** Stellt die Werkstatt auf und liefert, was die Zahnräder je Bild weiterdreht. */
export async function buildWorkshop(stage: MinigameStage): Promise<(dt: number) => void> {
  const put = async (
    role: string,
    parts: readonly PropPart[],
    x: number,
    z: number,
    turn = 0,
    key = 0,
  ) => {
    buildProp(stage, role, parts, key, { x, z, turn, compact: true });
    await stage.pace();
  };
  await put('werkbank', BENCH, 0, 0);
  await put('werkstattwand', WALL, 0, WALL_Z);
  await put('taschenuhr', WATCH, -10.6, 3.2, -0.35);
  await put('lampe', LAMP, 10.4, 3.4, Math.PI);
  await put('schraube', SCREW, -8.9, -1.6, 0.9, 0);
  await put('schraube', SCREW, 9.2, -1.4, -0.7, 1);
  const wheels: { node: TransformNode; speed: number }[] = [];
  for (const [n, { x, y, r, speed, color, dark }] of GEARS.entries()) {
    const parts = gear(color, dark, 14);
    const at = { x, y, z: WALL_Z - 0.6, scale: r, compact: true };
    wheels.push({ node: buildProp(stage, 'zahnrad', parts, n, at), speed });
    await stage.pace();
  }
  return (dt) => {
    for (const { node, speed } of wheels) node.rotation.z += dt * speed;
  };
}
