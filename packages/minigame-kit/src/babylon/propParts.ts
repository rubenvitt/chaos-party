/**
 * Grundkörper der Katalog-Requisiten (CHAOS-245): was ein Requisit zeigt, wenn der Host kein
 * Modell liefert (Tests, NullEngine, headless Apple-Host, Laden gescheitert). Modell-Maße in
 * Metern, Boden y = 0, vorn = +Z, `akzent`/`zustand` wie im Modell; die Spielgröße setzt das
 * Spiel über `placeProp(…, { scale })`. Neue Requisiten bekommen hier ihre Zeile, sobald ein
 * Spiel sie aufstellt.
 */
import { SLOT_COLOR, STATE_COLOR, type PropPart } from './parts.ts';

const MATT = { finish: 'matt' } as const;
const LACK = { finish: 'lack' } as const;
const METAL = { finish: 'metall' } as const;
const ROUND = { ...MATT, detail: 10 } as const;

export const PROP_PARTS = {
  toaster: [
    ['box', [0.86, 0.57, 0.46], SLOT_COLOR, [0, 0.285, 0]],
    ['box', [0.8, 0.05, 0.4], '#c9ced6', [0, 0.6, 0], METAL],
    ['box', [0.07, 0.17, 0.11], '#3b3b44', [0.47, 0.34, 0]],
  ],
  toast: [['box', [0.38, 0.44, 0.1], STATE_COLOR, [0, 0.22, 0], MATT]],
  mausefalle: [
    ['box', [0.42, 0.06, 0.8], '#dcae78', [0, 0.03, 0], MATT],
    ['box', [0.2, 0.015, 0.2], '#c9ced6', [0, 0.068, -0.2], METAL],
    ['box', [0.3, 0.07, 0.07], '#5b6470', [0, 0.095, 0.02], METAL],
  ],
  'mausefalle-buegel': [
    ['box', [0.4, 0.025, 0.025], '#c9ced6', [0, 0.015, 0.175], METAL],
    ['box', [0.025, 0.025, 0.35], '#c9ced6', [-0.19, 0.015, 0], METAL],
    ['box', [0.025, 0.025, 0.35], '#c9ced6', [0.19, 0.015, 0], METAL],
  ],
  kaese: [['box', [0.32, 0.2, 0.22], '#ffcf33', [0, 0.1, 0], MATT]],
  bienenstock: [
    ['cyl', [1.04, 1.04, 0.3], '#e8b04a', [0, 0.15, 0], MATT],
    ['cyl', [0.9, 0.9, 0.25], '#b9772a', [0, 0.425, 0], MATT],
    ['cyl', [0.66, 0.66, 0.25], '#e8b04a', [0, 0.675, 0], MATT],
    ['cyl', [0.3, 0.3, 0.2], '#b9772a', [0, 0.9, 0], MATT],
    ['box', [0.25, 0.15, 0.05], '#2b2118', [0, 0.15, 0.52]],
  ],
  honigtopf: [
    ['cyl', [0.42, 0.42, 0.32], '#dff4ff', [0, 0.16, 0], { alpha: 0.35, finish: 'glanz' }],
    ['cyl', [0.456, 0.456, 0.15], SLOT_COLOR, [0, 0.205, 0], LACK],
    ['cyl', [0.42, 0.42, 0.07], '#c4673a', [0, 0.405, 0], MATT],
    ['box', [0.06, 0.08, 0.06], '#6b3415', [0, 0.44, 0.17]],
  ],
  biene: [
    ['ball', [0.28, 0.3, 0.48], '#ffd43b', [0, 0.19, 0]],
    ['box', [0.29, 0.31, 0.08], '#2b2118', [0, 0.19, 0]],
    ['box', [0.2, 0.02, 0.12], '#ffffff', [-0.14, 0.33, -0.03], { alpha: 0.7 }],
    ['box', [0.2, 0.02, 0.12], '#ffffff', [0.14, 0.33, -0.03], { alpha: 0.7 }],
  ],
  eichel: [
    ['ball', [0.24, 0.3, 0.24], '#b0703a', [0, 0.15, 0], ROUND],
    ['ball', [0.27, 0.15, 0.27], '#5b3a22', [0, 0.3, 0], ROUND],
  ],
  'eichel-faul': [
    ['ball', [0.24, 0.3, 0.24], '#7f8f3a', [0, 0.15, 0], ROUND],
    ['ball', [0.08], '#3d4a1c', [-0.09, 0.2, 0.08], ROUND],
    ['ball', [0.08], '#3d4a1c', [0.09, 0.2, 0.08], ROUND],
  ],
  kescher: [
    [
      'ring',
      [0.6, 0.04],
      '#c9ced6',
      [0, 0.32, 0.415],
      { finish: 'metall', detail: 24, rot: [-0.15] },
    ],
    ['cyl', [0.6, 0.12, 0.3], '#ffffff', [0, 0.17, 0.415], { alpha: 0.55, detail: 16 }],
    ['box', [0.07, 0.07, 0.95], '#8a5a3c', [0, 0.2, -0.25], MATT],
  ],
  giesskanne: [['box', [0.5, 0.5, 0.3], '#4f9a7a', [0, 0.25, 0], MATT]],
  blumentopf: [['box', [0.46, 0.5, 0.46], '#c8662a', [0, 0.25, 0], MATT]],
  rasensprenger: [
    ['cyl', [0.6, 0.6, 0.1], '#2f8f4e', [0, 0.05, 0], LACK],
    ['cyl', [0.14, 0.14, 0.3], '#ffd43b', [0, 0.25, 0], LACK],
    ['box', [0.84, 0.06, 0.08], '#c9ced6', [0, 0.41, 0], METAL],
    ['box', [0.06, 0.1, 0.1], '#3b3b44', [-0.39, 0.4, 0]],
  ],
  schlauchtrommel: [
    ['box', [0.58, 0.06, 0.3], '#c9ced6', [0, 0.03, 0], METAL],
    [
      'cyl',
      [0.5, 0.5, 0.42],
      '#2f8f4e',
      [0, 0.34, 0],
      { finish: 'lack', rot: [0, 0, Math.PI / 2] },
    ],
  ],
  matscheimer: [
    ['cyl', [0.62, 0.5, 0.6], '#9aa3ad', [0, 0.3, 0], METAL],
    ['cyl', [0.56, 0.56, 0.04], SLOT_COLOR, [0, 0.43, 0], MATT],
  ],
  regenwolke: [0, 1, 2, 3].map((n): PropPart => {
    const at = [(n - 1.5) * 0.4, 0.35 + (n % 2) * 0.2, 0];
    return ['ball', [0.65, 0.5, 1.1], '#8f9aa8', at, ROUND];
  }),
  tuer: [
    ['box', [0.14, 2.29, 0.5], '#8a5a3c', [-0.58, 1.145, 0], MATT],
    ['box', [0.14, 2.29, 0.5], '#8a5a3c', [0.58, 1.145, 0], MATT],
    ['box', [1.3, 0.13, 0.5], '#8a5a3c', [0, 2.225, 0], MATT],
    ['box', [1.02, 2.08, 0.08], STATE_COLOR, [0, 1.12, 0]],
    ['ball', [0.1], '#ffd43b', [0.34, 1.1, 0.08], METAL],
  ],
  sammelkorb: [
    ['cyl', [0.72, 0.48, 0.3], '#d9a95c', [0, 0.15, 0], MATT],
    ['ring', [0.67, 0.05], SLOT_COLOR, [0, 0.2, 0], { finish: 'lack', detail: 24 }],
    ['box', [0.05, 0.05, 0.05], '#8a5a3c', [0, 0.68, 0], MATT],
  ],
  fliegenpilz: [
    ['cyl', [0.15, 0.2, 0.45], '#fff1d6', [0, 0.225, 0], MATT],
    ['ball', [0.6, 0.33, 0.6], '#e0233d', [0, 0.45, 0], LACK],
    ['ball', [0.12], '#ffffff', [0.12, 0.56, 0.1], ROUND],
    ['ball', [0.12], '#ffffff', [-0.14, 0.55, -0.06], ROUND],
  ],
  baumstumpf: [
    ['cyl', [0.7, 0.95, 0.56], '#8a5a3c', [0, 0.28, 0], MATT],
    ['cyl', [0.64, 0.64, 0.05], '#e0b57c', [0, 0.585, 0], MATT],
  ],
  ast: [['cyl', [0.12, 0.2, 1.1], '#7a5230', [0, 0.1, 0], { ...MATT, rot: [0, 0, Math.PI / 2] }]],
  steg: [
    ['box', [1.2, 0.06, 0.8], '#a8784a', [0, 0.52, 0], MATT],
    ['box', [1.1, 0.48, 0.06], '#6b4428', [0, 0.25, 0.3], MATT],
    ['box', [1.1, 0.48, 0.06], '#6b4428', [0, 0.25, -0.3], MATT],
  ],
  quietscheente: [
    ['ball', [0.4, 0.32, 0.6], '#ffd43b', [0, 0.16, 0], MATT],
    ['ball', [0.28], '#ffd43b', [0, 0.38, 0.14], MATT],
    ['box', [0.14, 0.05, 0.12], '#ff8c42', [0, 0.36, 0.3], MATT],
  ],
  seifenstueck: [['box', [0.7, 0.2, 0.5], '#ff9fc4', [0, 0.1, 0], MATT]],
  tuerschild: [['box', [0.46, 0.47, 0.08], '#c9a27a', [0, 0.235, 0], MATT]],
} as const satisfies Record<string, readonly PropPart[]>;

export type PropPartsId = keyof typeof PROP_PARTS;
