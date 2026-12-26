/**
 * Ort von Pudding-Gerangel (CHAOS-266): eine riesige Küche. Der Pudding steht auf dem gedeckten
 * Kaffeetisch, die Figuren sind so klein wie Zuckerstücke. Reine Kulisse aus Grundkörpern, je Farbe
 * ein Mesh (`compact`), läuft darum auf beiden Hosts gleich.
 */
import { buildProp, type MinigameStage, type PropPart } from '@chaos-party/minigame-kit/babylon';
import { TUNING } from './logic.ts';

const MATT = { finish: 'matt' } as const;
const LACK = { finish: 'lack' } as const;
const GLANZ = { finish: 'glanz' } as const;
const DOWN = TUNING.killY - 0.3;
const WALL_Z = 17;

const range = (count: number) => Array.from({ length: count }, (_, n) => n);

/** Tischplatte mit rosa Karodecke. */
const TABLE: readonly PropPart[] = [
  ['box', [64, 1, 30], '#fff3ea', [0, -0.5, 1], MATT],
  ...range(11).map((n): PropPart => [
    'box',
    [2.6, 0.02, 30],
    '#ffc3cf',
    [(n - 5) * 5.2, 0, 1],
    MATT,
  ]),
  ...range(6).map((n): PropPart => ['box', [64, 0.03, 2.6], '#ffb0c0', [0, 0, n * 5.2 - 12], MATT]),
];
/** Fliesenwand: Fugen hell, Fliesen in zwei Tönen. */
const WALL: readonly PropPart[] = [
  ['box', [80, 40, 0.6], '#e8f6f2', [0, 8, 0.5], MATT],
  ...range(4).flatMap((row) =>
    range(15).map((n): PropPart => {
      const color = (n + row) % 5 === 0 ? '#ffd166' : '#5cc8bd';
      return ['box', [4, 4, 0.2], color, [(n - 7) * 4.3, row * 4.3 + 1, 0.1], GLANZ];
    }),
  ),
];
/** Fenster mit Vorhang und Abendhimmel. */
const WINDOW: readonly PropPart[] = [
  ['box', [9, 10, 0.3], '#a5e0ff', [0, 0, 0], { ...MATT, emissive: 0.7 }],
  ['ball', [3, 3, 0.2], '#fff2b3', [1.8, 1.4, -0.15], { ...MATT, emissive: 0.9 }],
  ['ball', [4.6, 1.5, 0.2], '#ffffff', [-1.6, -0.8, -0.2], { ...MATT, emissive: 0.6 }],
  ...[-4.7, 0, 4.7].map((x): PropPart => ['box', [0.5, 10.6, 0.5], '#ffffff', [x, 0, -0.2], LACK]),
  ...[-5.1, 0, 5.1].map((y): PropPart => ['box', [9.8, 0.5, 0.5], '#ffffff', [0, y, -0.2], LACK]),
  ...[-1, 1].map((s): PropPart => ['box', [2.4, 10, 0.6], '#ff6f91', [s * 5, 0.4, -0.7], MATT]),
];
/** Wandbrett mit Einmachgläsern und Teekanne. */
const SHELF: readonly PropPart[] = [
  ['box', [20, 0.6, 3.4], '#a86a3d', [0, 0, 0], MATT],
  ...['#e0233d', '#ff9f1c', '#8b5cf6'].flatMap((color, n): PropPart[] => [
    ['cyl', [2.4, 2.4, 3], color, [n * 3.3 - 8, 1.8, 0], GLANZ],
    ['cyl', [2.6, 2.6, 0.5], '#fff8e7', [n * 3.3 - 8, 3.5, 0], LACK],
  ]),
  ['ball', [4, 3.4, 3.4], '#4d7cff', [5, 1.9, 0], GLANZ],
  ['cyl', [0.4, 0.7, 2.6], '#4d7cff', [7.4, 2.3, 0], { ...GLANZ, rot: [0, 0, -0.8] }],
  ['ring', [2.2, 0.4], '#4d7cff', [2.8, 2, 0], { ...GLANZ, rot: [Math.PI / 2, 0, 0] }],
  ['ball', [0.8], '#ffd166', [5, 3.8, 0], LACK],
];
/** Kuchenständer unter dem Teller und Sahne, in die man plumpst. */
const STAND: readonly PropPart[] = [
  ['cyl', [3, 6.4, 1.7], '#ffffff', [0, 0.85, 0], GLANZ],
  ['cyl', [17.4, 18.4, 0.5], '#ffffff', [0, 0.2, 0], GLANZ],
  ...range(14).map((n): PropPart => {
    const angle = (n / 14) * Math.PI * 2;
    const size = 2.1 + (n % 3) * 0.4;
    const at = [Math.cos(angle) * 8.6, 0.35, Math.sin(angle) * 8.6];
    return ['ball', [size, 1.2, size], '#ffffff', at, { ...GLANZ, detail: 10 }];
  }),
];
const MILK: readonly PropPart[] = [
  ['box', [4, 6.4, 4], '#ffffff', [0, 3.2, 0], LACK],
  ['box', [4.05, 2.2, 4.05], '#3f8efc', [0, 2, 0], LACK],
  ['box', [3, 3, 3.9], '#3f8efc', [0, 6.4, 0], { ...LACK, rot: [0, 0, Math.PI / 4] }],
  ['box', [4, 0.9, 0.4], '#ffffff', [0, 8.6, 0], LACK],
];
const CUP: readonly PropPart[] = [
  ['cyl', [6.4, 6.8, 0.4], '#ffffff', [0, 0.2, 0], GLANZ],
  ['cyl', [4.6, 3, 3.2], '#ff9f1c', [0, 1.9, 0], GLANZ],
  ['cyl', [4.1, 4.1, 0.1], '#6b3f22', [0, 3.5, 0], GLANZ],
  ['ring', [2, 0.45], '#ff9f1c', [2.5, 2, 0], { ...GLANZ, rot: [Math.PI / 2, 0, 0] }],
];
const BERRY: readonly PropPart[] = [
  ['ball', [2.6, 3, 2.6], '#ff3b55', [0, 1.4, 0], GLANZ],
  ['cyl', [0.2, 2.1, 0.7], '#3fa34d', [0, 2.7, 0], { ...MATT, detail: 6 }],
];
const SUGAR: readonly PropPart[] = [
  ['box', [1.6], '#ffffff', [0, 0.8, 0], MATT],
  ['box', [1.6], '#ffffff', [1.9, 0.8, 0.4], { ...MATT, rot: [0, 0.5, 0] }],
  ['box', [1.6], '#fffdf5', [0.8, 2.4, 0.2], { ...MATT, rot: [0, 0.25, 0] }],
];

/** Stellt die Küche um den Pudding auf; `pace` verteilt den Aufbau. */
export async function buildKitchen(stage: MinigameStage): Promise<void> {
  const put = async (
    role: string,
    parts: readonly PropPart[],
    x: number,
    y: number,
    z: number,
    turn = 0,
  ) => {
    buildProp(stage, role, parts, role, { x, y: DOWN + y, z, turn, compact: true });
    await stage.pace();
  };
  await put('tisch', TABLE, 0, 0, 0);
  await put('fliesen', WALL, 0, 0, WALL_Z);
  await put('fenster', WINDOW, -8.5, 5.6, WALL_Z - 0.3);
  await put('wandbrett', SHELF, 8.5, 2.4, WALL_Z - 1.6);
  await put('staender', STAND, 0, 0, 0);
  await put('milch', MILK, -14.5, 0, 8.5, 0.5);
  await put('tasse', CUP, 14.2, 0, 7.5, -0.5);
  await put('erdbeere', BERRY, -12.4, 0, 0.4, 0.3);
  await put('zucker', SUGAR, 11.6, 0, -0.6, 0.4);
}
