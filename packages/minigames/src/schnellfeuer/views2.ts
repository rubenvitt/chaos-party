/**
 * Ansichten der zweiten fünf Mikro-Spiele (CHAOS-113): Nase, Tür, Brot, Schuh und Fotograf, aus
 * Teile-Tabellen gebaut und zu wenigen Meshes vereint (`compact`). Regeln wie in `views.ts`.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import {
  buildProp,
  SLOT_COLOR,
  type MinigameStage,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { Slot } from '@chaos-party/minigame-sdk';
import { ButterseiteGame } from './butterseite.ts';
import { CheeseGame } from './cheese.ts';
import type { MicroGame } from './micro.ts';
import { NiesenGame, type NoseThing } from './niesen.ts';
import { SchleifeGame, type LaceSide } from './schleife.ts';
import { SCHLUESSEL_RULES, SchluesselGame } from './schluessel.ts';
import { FIELD_X, FIELD_Z, PROP_Z, type LaneSpot, type ViewBuilder } from './viewKit.ts';

const MATT = { finish: 'matt' } as const;
const GLOW = { emissive: 0.9 } as const;
const SKIN = '#ef9f78';

/** Baut je Bahn die beweglichen Dinge eines Mikro-Spiels und zeigt sie nach dem Zustand. */
function perLane<P>(
  name: string,
  build: (make: Maker, lane: LaneSpot) => P,
  show: (parts: P, game: MicroGame | null, slot: Slot, x: number) => void,
): ViewBuilder {
  return async (stage, lanes) => {
    const root = stage.node(name, name);
    const built: { parts: P; slot: Slot; x: number }[] = [];
    for (const lane of lanes) {
      const { slot } = lane.player;
      built.push({ parts: build(maker(stage, root, lane), lane), slot, x: lane.x });
      await stage.pace();
    }
    return {
      root,
      sync(game) {
        for (const { parts, slot, x } of built) show(parts, game, slot, x);
      },
    };
  };
}

type Maker = (role: string, parts: readonly PropPart[], y?: number, z?: number) => TransformNode;

function maker(stage: MinigameStage, parent: TransformNode, lane: LaneSpot): Maker {
  return (role, parts, y = 0, z = PROP_Z) =>
    buildProp(stage, role, parts, lane.player.slot, {
      parent,
      x: lane.x,
      y,
      z,
      slotColor: lane.player.color,
      compact: true,
    });
}

// MG-191: eine große Nase je Bahn, davor nacheinander die kitzligen Dinge.

const NOSE: readonly PropPart[] = [
  ['cyl', [1.3, 1.4, 0.16], SLOT_COLOR, [0, -0.62, 0.1]],
  ['ball', [0.72, 1.05, 0.7], SKIN, [0, 0.1, 0.15], MATT],
  ['ball', [0.5, 0.46, 0.5], SKIN, [-0.3, -0.24, 0], MATT],
  ['ball', [0.5, 0.46, 0.5], SKIN, [0.3, -0.24, 0], MATT],
  ['ball', [0.2, 0.24, 0.16], '#7a3f33', [-0.24, -0.28, -0.2], MATT],
  ['ball', [0.2, 0.24, 0.16], '#7a3f33', [0.24, -0.28, -0.2], MATT],
];

const THINGS: Readonly<Record<NoseThing, readonly PropPart[]>> = {
  // Eine Schachtel, aus der das weiße Tuch schaut: Umriss und Farbe wie sonst keins der Dinge.
  taschentuch: [
    ['box', [0.95, 0.42, 0.5], '#4a53c9', [0, -0.12, 0]],
    ['box', [0.6, 0.04, 0.26], '#23286b', [0, 0.1, 0]],
    ['cyl', [0.62, 0.16, 0.5], '#ffffff', [0, 0.34, 0], { ...GLOW, detail: 5 }],
    ['cyl', [0.3, 0.1, 0.3], '#ffffff', [0.1, 0.62, 0], { ...GLOW, detail: 4 }],
  ],
  feder: [
    ['ball', [0.24, 0.92, 0.08], '#57c7b6', [0, 0.1, 0], { ...MATT, rot: [0, 0, -0.5] }],
    ['cyl', [0.04, 0.04, 1.15], '#f4efe2', [0, 0, -0.04], { ...MATT, rot: [0, 0, -0.5] }],
  ],
  pfeffer: [
    ['cyl', [0.36, 0.46, 0.5], '#3b3b44', [0, -0.1, 0]],
    ['ball', [0.4, 0.3, 0.4], '#c9ced6', [0, 0.18, 0], { finish: 'metall' }],
    ['ball', [0.09], '#2b2118', [-0.3, 0.32, -0.05]],
    ['ball', [0.09], '#2b2118', [0.28, 0.4, -0.05]],
    ['ball', [0.09], '#2b2118', [0.05, 0.48, -0.05]],
  ],
  blume: [
    ['cyl', [0.07, 0.07, 0.6], '#4f9a3f', [0, -0.25, 0.05], MATT],
    ...[0, 1, 2, 3, 4].map((petal): PropPart => {
      const angle = (petal / 5) * Math.PI * 2;
      const at = [Math.sin(angle) * 0.24, 0.16 + Math.cos(angle) * 0.24, 0];
      return ['ball', [0.3, 0.3, 0.12], '#ff6fa8', at, MATT];
    }),
    ['ball', [0.26, 0.26, 0.2], '#ffd43b', [0, 0.16, -0.05], MATT],
  ],
};

export const niesen = perLane(
  'niesen',
  (make) => ({
    nose: make('nase', NOSE, 1),
    things: Object.entries(THINGS).map(([id, parts]) => ({ id, node: make(id, parts) })),
    sneeze: make('nieser', [
      ['ball', [0.7, 0.6, 0.6], '#bfe9ff', [0, 0, 0], { alpha: 0.75 }],
      ['ball', [0.5], '#dff6ff', [-0.45, 0.1, 0.1], { alpha: 0.75 }],
      ['ball', [0.5], '#dff6ff', [0.45, 0.08, 0.1], { alpha: 0.75 }],
    ]),
    drops: make('spritzer', [
      ['ball', [0.2, 0.28, 0.12], '#5bbcf0', [-0.25, 0.3, 0], GLOW],
      ['ball', [0.18, 0.26, 0.12], '#5bbcf0', [0.26, 0.12, 0], GLOW],
      ['ball', [0.16, 0.22, 0.12], '#5bbcf0', [0.02, 0.42, 0], GLOW],
    ]),
  }),
  ({ nose, things, sneeze, drops }, game, slot, x) => {
    const state = game instanceof NiesenGame ? game : null;
    const index = state?.shown() ?? -1;
    const shown = state?.things[index];
    const since = state && index >= 0 ? state.time - state.startOf(index) : 0;
    const slide = Math.max(0, 1 - since / 0.1);
    for (const { id, node } of things) {
      node.setEnabled(id === shown);
      node.position.set(x + slide * 0.9, 0.62 + Math.sin(since * 14) * 0.05, PROP_Z - 0.75);
    }
    const sneezing = state?.sneezing(slot) === true;
    // Solange etwas kitzelt, zuckt die Nase.
    const itch = shown !== undefined && shown !== 'taschentuch';
    nose.rotation.z = itch ? Math.sin(since * 32) * 0.05 : 0;
    nose.rotation.x = sneezing ? -0.3 : 0;
    nose.scaling.setAll(sneezing ? 1.12 : 1);
    sneeze.setEnabled(sneezing);
    sneeze.position.set(x, 0.55, PROP_Z - 0.8);
    drops.setEnabled(state?.wet(slot) === true);
    drops.position.set(x, 0.95, PROP_Z - 0.35);
  },
);

// MG-195: Die Tür wandert mit ihrem Schloss an einer Schiene, der Schlüssel liegt davor.

/** z der Tür: dort, wo der Schlüssel anstößt. */
const DOOR_Z = PROP_Z + SCHLUESSEL_RULES.doorV * FIELD_Z + 0.5;

export const schluessel = perLane(
  'schluessel',
  (make) => {
    make(
      'schiene',
      [
        ['box', [2.3, 0.1, 2.3], '#8a6a4f', [0, 0.05, -0.75], MATT],
        ['box', [2.3, 0.12, 0.16], '#5b6470', [0, 1.62, 0]],
      ],
      0,
      DOOR_Z,
    );
    return {
      door: make(
        'tuer',
        [
          ['box', [0.66, 1.4, 0.12], SLOT_COLOR, [0, 0.82, 0]],
          ['box', [0.46, 0.5, 0.06], '#f4e3b0', [0, 0.62, -0.08], { finish: 'metall' }],
          ['cyl', [0.2, 0.2, 0.06], '#1d1a22', [0, 0.68, -0.1], { rot: [Math.PI / 2, 0, 0] }],
          ['box', [0.09, 0.22, 0.06], '#1d1a22', [0, 0.54, -0.1]],
        ],
        0,
        DOOR_Z,
      ),
      key: make('schluessel-bart', [
        ['ring', [0.4, 0.1], '#ffcf33', [0, 0, -0.42], { finish: 'metall' }],
        ['box', [0.1, 0.1, 0.62], '#ffcf33', [0, 0, 0.06], { finish: 'metall' }],
        ['box', [0.22, 0.1, 0.09], '#ffcf33', [0.1, 0, 0.3], { finish: 'metall' }],
        ['box', [0.16, 0.1, 0.09], '#ffcf33', [0.08, 0, 0.14], { finish: 'metall' }],
      ]),
    };
  },
  ({ door, key }, game, slot, x) => {
    const state = game instanceof SchluesselGame ? game : null;
    const lane = state?.lanes.get(slot);
    const t = state?.time ?? 0;
    const open = state !== null && (state.done(slot) || (lane && t - lane.openedAt < 0.25));
    door.position.x = x + (state?.lockAt(slot, lane?.doneAt ?? t) ?? 0) * FIELD_X;
    // Offen: Die Tür klappt nach hinten weg.
    door.rotation.x = open && lane && lane.openedAt >= 0 ? 1.25 : 0;
    const stuck = lane !== undefined && t < lane.stunUntil && !open;
    key.position.set(
      x + (lane?.x ?? 0) * FIELD_X,
      0.66,
      PROP_Z + (lane?.y ?? SCHLUESSEL_RULES.homeV) * FIELD_Z,
    );
    key.rotation.y = stuck ? Math.sin(t * 50) * 0.35 : 0;
  },
);

// MG-198: Das Brot fällt vor der Bahn herunter und dreht sich im Bild; die Pfote kommt seitlich.

export const butterseite = perLane(
  'butterseite',
  (make) => {
    make('teller', [
      ['cyl', [1.5, 1.2, 0.1], '#f6f3ee', [0, 0.2, 0]],
      ['cyl', [1.1, 1.1, 0.03], SLOT_COLOR, [0, 0.26, 0]],
    ]);
    return {
      bread: make('brot', [
        ['box', [1.05, 0.2, 0.85], '#c98a4b', [0, 0, 0], MATT],
        ['box', [0.92, 0.1, 0.74], '#ffe14d', [0, 0.14, 0], { emissive: 0.35 }],
      ]),
      paw: make('pfote', [
        ['box', [1, 0.24, 0.26], '#e58a34', [-0.6, 0, 0], MATT],
        ['ball', [0.42, 0.34, 0.4], '#fff1dc', [0, 0, 0], MATT],
      ]),
    };
  },
  ({ bread, paw }, game, slot, x) => {
    const state = game instanceof ButterseiteGame ? game : null;
    const slice = state?.breads.get(slot);
    const height = state?.height ?? 1;
    const y = 0.42 + height * 1.9;
    bread.position.y = y;
    bread.rotation.z = -(slice?.angle ?? Math.PI);
    const pounce = state?.pounce ?? 0;
    const side = state?.catSide ?? 1;
    paw.setEnabled(pounce > 0);
    paw.position.set(x - side * (1.25 - pounce * 0.6), y + 0.3, PROP_Z);
    paw.rotation.y = side > 0 ? 0 : Math.PI;
  },
);

// MG-199: Schuh mit zwei Schlaufen. Der blasse Ring zeigt, wie groß jede werden muss (die
// Schnürsenkel sind verschieden lang), der Pfeil darauf, wie herum man dafür kreist.

const SIDES: readonly (readonly [LaceSide, number])[] = [
  ['left', -1],
  ['right', 1],
];

export const schleife = perLane(
  'schleife',
  (make) => {
    make('schuh', [
      ['box', [1.1, 0.16, 1.9], '#fbf5e6', [0, 0.1, 0], MATT],
      ['box', [0.95, 0.4, 1], SLOT_COLOR, [0, 0.38, 0.4]],
      ['ball', [1.05, 0.6, 1.1], SLOT_COLOR, [0, 0.26, -0.35]],
      ['cyl', [0.5, 0.5, 0.05], '#3b3b44', [0, 0.58, 0.6]],
      ['box', [0.7, 0.05, 0.1], '#ffffff', [0, 0.6, 0.1]],
      ['box', [0.66, 0.05, 0.1], '#ffffff', [0, 0.58, -0.2]],
    ]);
    const z = PROP_Z - 0.35;
    const loop = (role: string) =>
      make(role, [['ring', [1, 0.2], '#ffffff', [0, 0, 0], GLOW]], 1, z);
    const goal = (role: string, side: number) =>
      make(
        role,
        [
          ['ring', [1, 0.07], '#3a3350', [0, 0, 0]],
          ['cyl', [0, 0.32, 0.36], '#3a3350', [side * 0.1, 0, 0.5], { rot: [0, 0, -side * 1.57] }],
        ],
        0.98,
        z,
      );
    return {
      loops: { left: loop('schlaufe-links'), right: loop('schlaufe-rechts') },
      goals: { left: goal('ziel-links', -1), right: goal('ziel-rechts', 1) },
      thumb: make('daumen', [['ball', [0.24], '#ffb02e', [0, 0, 0], GLOW]]),
      knot: make('knoten', [
        ['ball', [0.5], '#6b4a34', [0, 0, 0], MATT],
        ['ring', [0.55, 0.16], '#8a6a4f', [0, 0, 0], { ...MATT, rot: [0.6, 0, 0.5] }],
      ]),
    };
  },
  ({ loops, goals, thumb, knot }, game, slot, x) => {
    const state = game instanceof SchleifeGame ? game : null;
    const angle = (state?.shoes.get(slot)?.crank.turns ?? 0) * Math.PI * 2;
    for (const [side, sign] of SIDES) {
      const progress = state?.progress(slot, side) ?? 0;
      const size = 0.35 + (state?.need[side] ?? 3) * 0.15;
      goals[side].setEnabled(progress < 1);
      goals[side].scaling.setAll(size);
      loops[side].setEnabled(progress > 0.02);
      loops[side].scaling.setAll(size * Math.max(0.1, progress));
      for (const ring of [goals[side], loops[side]]) {
        ring.rotation.x = -0.75;
        ring.position.x = x + sign * (0.08 + size / 2);
      }
    }
    // Der Punkt kreist mit dem Daumen: oben, rechts, unten, links.
    thumb.setEnabled(state !== null && !state.done(slot));
    thumb.position.set(x + Math.sin(angle) * 1.05, 0.4, PROP_Z - 0.2 + Math.cos(angle) * 1.15);
    knot.setEnabled(state?.knotted(slot) === true);
    knot.position.set(x, 1.15, PROP_Z - 0.4);
  },
);

// MG-200: ein Gesicht je Bahn, davor die Kamera, deren Blitzlicht sich sichtbar auflädt.

export const cheese = perLane(
  'cheese',
  (make) => ({
    face: make(
      'gesicht',
      [
        ['ball', [1.25, 1.2, 1], '#ffd9b0', [0, 0, 0], MATT],
        ['ball', [0.17, 0.24, 0.1], '#2b2118', [-0.25, 0.22, -0.45]],
        ['ball', [0.17, 0.24, 0.1], '#2b2118', [0.25, 0.22, -0.45]],
        ['cyl', [0.5, 1.15, 0.36], SLOT_COLOR, [0, 0.58, 0.05]],
      ],
      1.15,
    ),
    grin: make(
      'lachen',
      [
        ['ball', [0.78, 0.5, 0.2], '#8a1f3a', [0, 0, 0]],
        ['box', [0.56, 0.13, 0.1], '#ffffff', [0, 0.09, -0.08], GLOW],
        ['ball', [0.3, 0.14, 0.12], '#ff7d9a', [0, -0.13, -0.07]],
      ],
      0.92,
      PROP_Z - 0.48,
    ),
    grumpy: make('schnute', [['box', [0.36, 0.08, 0.08], '#5b2a22']], 0.92, PROP_Z - 0.5),
    camera: make('kamera', [
      ['box', [0.85, 0.5, 0.36], '#3b3b44', [0, 0, 0]],
      ['box', [0.6, 0.28, 0.04], '#9fd8ff', [0, 0, -0.2], { emissive: 0.4 }],
      ['cyl', [0.36, 0.36, 0.24], '#1d1a22', [0, 0, 0.28], { rot: [Math.PI / 2, 0, 0] }],
    ]),
    lamp: make('blitzlicht', [['ball', [0.42], '#ffe21f', [0, 0, 0], GLOW]]),
    flash: make('blitz', [
      ['ball', [1.7, 1.2, 0.4], '#ffffff', [0, 0, 0], { ...GLOW, alpha: 0.8 }],
    ]),
  }),
  ({ face, grin, grumpy, camera, lamp, flash }, game, slot, x) => {
    const state = game instanceof CheeseGame ? game : null;
    const smiling = state?.smiling(slot) === true;
    grin.setEnabled(smiling);
    grumpy.setEnabled(!smiling);
    face.scaling.y = smiling ? 1.05 : 1;
    const raise = state?.raise;
    const up = state && raise ? Math.min(1, (state.time - raise.upAt) / 0.15) : 0;
    const y = 0.12 + up * 0.4;
    camera.position.set(x, y, PROP_Z - 1.55);
    // Ohne Ladung bleibt das Lämpchen klein: So sieht man die Finte.
    const charge = state?.charge ?? 0;
    lamp.scaling.setAll(0.35 + charge * 1.6);
    lamp.position.set(x + 0.42, y + 0.4, PROP_Z - 1.6);
    flash.setEnabled(state?.flashing === true);
    flash.position.set(x, 0.75, PROP_Z - 1.2);
  },
);
