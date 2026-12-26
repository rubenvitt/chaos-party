/**
 * Ort von Piñata-Poker (CHAOS-266): ein Innenhof beim Straßenfest, mit bunter Hauswand, Girlanden,
 * Lichterkette und Kaktuskübeln. Reine Kulisse aus Grundkörpern, je Farbe ein Mesh.
 */
import { buildProp, type MinigameStage, type PropPart } from '@chaos-party/minigame-kit/babylon';

const MATT = { finish: 'matt' } as const;
const LACK = { finish: 'lack' } as const;
const range = (count: number) => Array.from({ length: count }, (_, n) => n);
const PARTY = ['#ff3d8b', '#00c2a8', '#ffd23f', '#7b5cff', '#ff7a1a', '#2fa8ff'] as const;
const party = (n: number) => PARTY[n % PARTY.length] ?? '#ffd23f';
const UP = Math.PI / 2;

/** Höhe, auf der die Piñata hängt. */
export const BEAM = 8;
const WALL_Z = 6.5;

const FLOOR: readonly PropPart[] = [
  ['box', [44, 0.4, 24], '#e79a63', [0, -0.22, 0], MATT],
  ...range(8).flatMap((row) =>
    range(15)
      .filter((n) => (n + row) % 2 === 0)
      .map((n): PropPart => {
        return ['box', [2.3, 0.02, 2.3], '#d4794a', [(n - 7) * 2.4, -0.01, row * 2.4 - 9.6], MATT];
      }),
  ),
];
const door = (x: number, color: string, height: number): PropPart[] => [
  ['box', [3, height, 0.3], '#fff3d9', [x, height / 2, -0.3], MATT],
  ['cyl', [3, 3, 0.3], '#fff3d9', [x, height, -0.3], { ...MATT, rot: [UP, 0, 0] }],
  ['box', [2.4, height, 0.4], color, [x, height / 2, -0.36], LACK],
  ['cyl', [2.4, 2.4, 0.4], color, [x, height, -0.36], { ...LACK, rot: [UP, 0, 0] }],
];
const shutters = (x: number, color: string): PropPart[] => [
  ['box', [2.4, 2.6, 0.3], '#fff3d9', [x, 5.4, -0.25], MATT],
  ['box', [2, 2.2, 0.3], '#ffe9a0', [x, 5.4, -0.32], { ...MATT, emissive: 0.7 }],
  ['box', [0.14, 2.2, 0.1], '#fff3d9', [x, 5.4, -0.5], MATT],
  ...[-1, 1].map((s): PropPart => ['box', [1, 2.4, 0.16], color, [x + s * 1.8, 5.4, -0.4], LACK]),
  ['box', [2.8, 0.7, 0.8], '#b4552d', [x, 3.7, -0.7], MATT],
  ...range(4).map((n): PropPart => [
    'ball',
    [0.7],
    party(n),
    [x - 1 + n * 0.68, 4.15, -0.75],
    MATT,
  ]),
];
const WALL: readonly PropPart[] = [
  ['box', [12.5, 13, 0.5], '#ff8a5c', [-16.2, 6, 0], MATT],
  ['box', [20, 13, 0.5], '#ffc64a', [0, 6, 0.1], MATT],
  ['box', [12.5, 13, 0.5], '#3fbfb0', [16.2, 6, 0], MATT],
  ['box', [44, 1.1, 0.3], '#b4552d', [0, 0.4, -0.3], MATT],
  ...door(0, '#7b3fe4', 3.4),
  ...door(-14, '#00a896', 3),
  ...door(14, '#ff3d8b', 3),
  ...shutters(-6, '#00a896'),
  ...shutters(6, '#ff3d8b'),
];
/** Balken zwischen zwei gestreiften Pfosten. */
const GATE: readonly PropPart[] = [
  ['cyl', [0.5, 0.5, 19.4], '#8a4f2a', [0, 0.25, 0], { ...MATT, rot: [0, 0, UP] }],
  ...[-1, 1].flatMap((side) =>
    range(9).map((n): PropPart => {
      const color = n % 2 === 0 ? '#ffffff' : '#ff3d8b';
      return ['cyl', [0.6, 0.6, 1], color, [side * 9.4, 0.5 + n - BEAM, 0], LACK];
    }),
  ),
];
/** Durchhängende Leine: Wimpel und Lampions im Wechsel. */
const GARLAND: readonly PropPart[] = range(17).flatMap((n): PropPart[] => {
  const x = (n - 8) * 1.35;
  const sag = (x / 10.8) ** 2 * 1.5;
  const flag: PropPart =
    n % 4 === 2
      ? ['ball', [0.75, 0.9, 0.75], '#fff0a8', [x, sag - 0.5, 0], { ...MATT, emissive: 0.8 }]
      : ['box', [0.95, 1.1, 0.05], party(n), [x, sag - 0.6, 0], MATT];
  return [
    ['box', [1.4, 0.07, 0.07], '#7a4a2a', [x, sag, 0], { ...MATT, rot: [0, 0, x * 0.026] }],
    flag,
  ];
});
const CACTUS: readonly PropPart[] = [
  ['cyl', [1.9, 1.4, 1.4], '#d2552d', [0, 0.7, 0], MATT],
  ['cyl', [2.1, 2.1, 0.3], '#e8703f', [0, 1.4, 0], MATT],
  ['ball', [1.2, 3.6, 1.2], '#2f9e63', [0, 2.8, 0], MATT],
  ['ball', [1.3, 0.65, 0.65], '#2f9e63', [0.8, 2.9, 0], MATT],
  ['ball', [0.65, 1.5, 0.65], '#2f9e63', [1.3, 3.5, 0], MATT],
  ['ball', [0.6], '#ff5fa2', [0, 4.6, 0], LACK],
];
const TABLE: readonly PropPart[] = [
  ['box', [4.4, 2, 2.2], '#ff3d8b', [0, 1, 0], MATT],
  ['box', [4.7, 0.2, 2.5], '#ffffff', [0, 2.05, 0], MATT],
  ['cyl', [2, 2, 0.8], '#fff3d9', [-0.9, 2.55, 0], LACK],
  ['cyl', [1.4, 1.4, 0.7], '#ff8fb8', [-0.9, 3.3, 0], LACK],
  ['ball', [0.4], '#e0233d', [-0.9, 3.8, 0], LACK],
  ['cyl', [1, 0.7, 1.1], '#2fa8ff', [1.1, 2.7, 0.2], LACK],
];

/** Stellt den Innenhof auf; `pace` verteilt den Aufbau. */
export async function buildCourtyard(stage: MinigameStage): Promise<void> {
  const put = async (
    role: string,
    parts: readonly PropPart[],
    x: number,
    y: number,
    z: number,
    key = 0,
  ) => {
    buildProp(stage, role, parts, key, { x, y, z, compact: true });
    await stage.pace();
  };
  await put('pflaster', FLOOR, 0, 0, 0);
  await put('hauswand', WALL, 0, 0, WALL_Z);
  await put('balken', GATE, 0, BEAM, 0.4);
  await put('girlande', GARLAND, 0, 7.6, 4.2);
  await put('kaktus', CACTUS, -11.3, 0, 3.6, 0);
  await put('kaktus', CACTUS, 10.9, 0, 4.4, 1);
  await put('festtisch', TABLE, -7.4, 0, 4.6);
}
