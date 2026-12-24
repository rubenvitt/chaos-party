/**
 * Schattenraten (MG-097) – Ansicht: Dachbodenwand, links und rechts Regale mit je drei Dingen, in der
 * Mitte der Schatten auf einem hellen Laken. Er ist dasselbe Modell, schwarz und platt gedrückt, und
 * wird mit der Zeit gestreckt und verdreht. Die Lampen leuchten in Slot-Farbe.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildCrosshair,
  buildProp,
  createCamera,
  KitMinigame,
  type MinigameStage,
  type PropPart,
  SLOT_COLOR,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { SchattenBot } from './bot.ts';
import { SCHATTENRATEN_INFO as INFO } from './info.ts';
import { PLACES, SchattenLogic, THINGS, type SchattenEvent, type Torch } from './logic.ts';

const ATTIC = arenaLayout({ form: 'eckig', halfX: 7, halfZ: 2.6 });
const LACK = { finish: 'lack', detail: 16 } as const;
const MATT = { finish: 'matt', detail: 14 } as const;
const UP = Math.PI / 2;
const WALL = 1.6;
const SHEET = { x: 0, y: 4.9 } as const;
const BLACK = '#17121f';

const LOFT: readonly PropPart[] = [
  ['box', [15, 9.6, 0.3], '#6b4a34', [0, 4.9, WALL + 0.5], MATT],
  ...[0.9, 3.3, 5.7, 8.1].map((y): PropPart => {
    return ['box', [15, 0.12, 0.1], '#523625', [0, y, WALL + 0.32], MATT];
  }),
  ['box', [6.4, 6.2, 0.12], '#fff3d6', [SHEET.x, SHEET.y, WALL + 0.24], MATT],
  ['cyl', [0.2, 0.2, 7], '#c98b4f', [0, 8.05, WALL + 0.1], { ...MATT, rot: [0, 0, UP] }],
  ...PLACES.map(({ x, y }): PropPart => [
    'box',
    [2.5, 0.18, 1.3],
    '#e0a765',
    [x, y - 0.95, WALL - 0.3],
    MATT,
  ]),
];
/** Acht Dinge mit klarem Umriss von vorn, je etwa 1,6 m groß, Mitte im Ursprung. */
const SHAPES: readonly (readonly PropPart[])[] = [
  // Teekanne: rund, Tülle rechts, Henkel links
  [
    ['ball', [1.05, 0.9, 0.9], '#4dabf7', [0, -0.18, 0], LACK],
    ['ball', [0.5, 0.22, 0.5], '#1c7ed6', [0, 0.28, 0], LACK],
    ['ball', [0.18], '#ffd43b', [0, 0.45, 0], LACK],
    ['cyl', [0.14, 0.24, 0.7], '#4dabf7', [0.62, 0, 0], { ...LACK, rot: [0, 0, -0.8] }],
    ['ring', [0.62, 0.13], '#1c7ed6', [-0.56, -0.12, 0], { ...LACK, rot: [UP] }],
  ],
  // Gießkanne: eckig, lange Tülle mit Brause, Bügel oben
  [
    ['cyl', [0.85, 0.95, 0.85], '#37b24d', [-0.12, -0.22, 0], LACK],
    ['cyl', [0.12, 0.2, 0.95], '#37b24d', [0.6, 0.02, 0], { ...LACK, rot: [0, 0, -0.75] }],
    ['cyl', [0.42, 0.2, 0.16], '#ffd43b', [0.96, 0.4, 0], { ...LACK, rot: [0, 0, -0.75] }],
    ['ring', [0.72, 0.12], '#2b8a3e', [-0.12, 0.3, 0], { ...LACK, rot: [UP] }],
  ],
  // Tasse: Becher mit Henkel links
  [
    ['cyl', [0.95, 0.75, 1], '#ff6b6b', [0.1, -0.1, 0], LACK],
    ['ring', [0.66, 0.15], '#c92a2a', [-0.46, -0.08, 0], { ...LACK, rot: [UP] }],
    ['cyl', [0.8, 0.8, 0.05], '#fff3d6', [0.1, 0.41, 0], LACK],
  ],
  // Stehlampe: Schirm, Stange, Fuß
  [
    ['cyl', [0.6, 1.25, 0.65], '#ffd43b', [0, 0.45, 0], { ...LACK, emissive: 0.2 }],
    ['cyl', [0.12, 0.12, 0.9], '#a8703c', [0, -0.2, 0], MATT],
    ['cyl', [0.7, 0.8, 0.14], '#a8703c', [0, -0.68, 0], MATT],
  ],
  // Regenschirm: Halbkugel, Stock, Haken
  [
    ['ball', [1.5, 0.9, 1.2], '#be4bdb', [0, 0.32, 0], LACK],
    ['cyl', [0.1, 0.1, 1.2], '#5c3a1e', [0, -0.35, 0], MATT],
    ['ring', [0.34, 0.1], '#5c3a1e', [0.14, -0.86, 0], { ...MATT, rot: [UP] }],
    ['cyl', [0.05, 0.1, 0.26], '#5c3a1e', [0, 0.85, 0], MATT],
  ],
  // Pfanne: Scheibe, dicker kurzer Stiel
  [
    ['cyl', [1.05, 1.05, 0.2], '#495057', [0, 0.28, 0], { ...LACK, rot: [UP] }],
    ['cyl', [0.8, 0.8, 0.24], '#ffd43b', [0, 0.28, 0], { ...LACK, rot: [UP] }],
    ['box', [0.24, 0.85, 0.16], '#212529', [0, -0.6, 0], LACK],
  ],
  // Tennisschläger: Ring, Saiten, langer dünner Stiel
  [
    ['ring', [0.95, 0.12], '#ff922b', [0, 0.4, 0], { ...LACK, rot: [UP] }],
    ['box', [0.05, 0.85, 0.05], '#ffffff', [0, 0.4, 0], LACK],
    ['box', [0.85, 0.05, 0.05], '#ffffff', [0, 0.4, 0], LACK],
    ['box', [0.13, 1, 0.13], '#d9480f', [0, -0.52, 0], LACK],
  ],
  // Gitarre: zwei Bäuche, Hals, Kopf
  [
    ['cyl', [0.95, 0.95, 0.24], '#d9822b', [0, -0.48, 0], { ...LACK, rot: [UP] }],
    ['cyl', [0.7, 0.7, 0.24], '#d9822b', [0, 0.02, 0], { ...LACK, rot: [UP] }],
    ['cyl', [0.28, 0.28, 0.26], '#3b2413', [0, -0.2, -0.02], { ...LACK, rot: [UP] }],
    ['box', [0.16, 0.9, 0.12], '#5c3a1e', [0, 0.55, 0], MATT],
    ['box', [0.32, 0.26, 0.12], '#3b2413', [0, 1, 0], MATT],
  ],
];
const dark = (parts: readonly PropPart[]): PropPart[] => {
  return parts.map(([shape, size, , at, look]): PropPart => {
    const rest = { ...look, finish: 'matt' as const };
    delete rest.emissive;
    return [shape, size, BLACK, at ?? [0, 0, 0], rest];
  });
};
const BEAM: readonly PropPart[] = [
  ['cyl', [2, 2, 0.02], '#fff3a0', [0, 0, 0], { rot: [UP], alpha: 0.3, emissive: 0.9, detail: 28 }],
];
const TORCH: readonly PropPart[] = [
  ['cyl', [0.3, 0.24, 0.7], SLOT_COLOR, [0, 0, 0], LACK],
  ['cyl', [0.5, 0.32, 0.26], '#2b2b33', [0, 0.42, 0], LACK],
  ['cyl', [0.42, 0.42, 0.04], '#fff3a0', [0, 0.56, 0], { ...LACK, emissive: 0.9 }],
];

interface Light {
  readonly cross: TransformNode;
  readonly beam: TransformNode;
  readonly torch: TransformNode;
}

class Schattenraten extends KitMinigame<SchattenLogic, SchattenEvent> {
  private readonly things: TransformNode[] = [];
  private readonly shadows: { outer: TransformNode; inner: TransformNode }[] = [];
  private readonly lights = new Map<Slot, Light>();

  constructor() {
    super(INFO, 'schatten', SchattenLogic, SchattenBot);
  }

  protected async build(stage: MinigameStage, _logic: SchattenLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', ATTIC, {
      position: { x: -1.5, y: 6, z: -16.5 },
      target: { x: -1.5, y: 4.1, z: 0 },
    });
    await buildArena(stage, ATTIC, { ort: 'dachboden', kulisse: true });
    buildProp(stage, 'dachbodending', LOFT, 'wand');
    for (const [thing, parts] of SHAPES.entries()) {
      await stage.pace();
      this.things.push(buildProp(stage, 'dachbodending', parts, thing, { hidden: true }));
      // Außen strecken, innen drehen: Zusammen schert das den Umriss.
      const outer = stage.node('schattenrahmen', String(thing));
      const inner = buildProp(stage, 'schatten', dark(parts), thing, { parent: outer });
      outer.position.set(SHEET.x, SHEET.y, WALL + 0.12);
      outer.setEnabled(false);
      this.shadows.push({ outer, inner });
    }
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      this.lights.set(slot, {
        cross: buildCrosshair(stage, player),
        beam: buildProp(stage, 'lichtkegel', BEAM, slot),
        torch: buildProp(stage, 'taschenlampe', TORCH, slot, { slotColor }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: SchattenLogic): null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    return null;
  }

  protected override status(slot: Slot, logic: SchattenLogic) {
    const gain = logic.torch(slot)?.gain ?? 0;
    if (logic.rounds.phase !== 'loesen') return undefined;
    return gain > 0 ? `+${gain}` : 'daneben';
  }

  protected override banner({ factor, right, rounds }: SchattenLogic) {
    if (rounds.phase === 'loesen') return `${THINGS[right]?.name ?? ''}!`;
    return rounds.phase === 'warten'
      ? undefined
      : factor > 1
        ? 'Was ist das? Zählt doppelt!'
        : 'Was ist das?';
  }

  protected onEvent(event: SchattenEvent, fx: Sdk.MinigameFx, logic: SchattenLogic): void {
    if (event.type === 'swap') {
      fx.sound('whoosh', { volume: 0.5 });
      return;
    }
    if (event.type === 'phase') {
      if (event.phase === 'zeigen') fx.sound('pop');
      if (event.phase === 'loesen') {
        fx.sound('score', { volume: 0.5 });
        fx.burst('sparkle', { ...logic.placeOf(logic.right), z: WALL - 0.8 });
      }
      return;
    }
    const { gain, slot } = event.torch;
    if (gain === 0) return;
    const at = this.figures.get(slot)?.root.position;
    fx.burst(
      'confetti',
      { x: at?.x ?? 0, y: 1.6, z: at?.z ?? 0 },
      this.figures.get(slot)?.player.color,
    );
  }

  protected sync(dt: number, logic: SchattenLogic): void {
    const now = logic.clock.time;
    const { phase } = logic.rounds;
    const solving = phase === 'loesen' || phase === 'ende';
    for (const [thing, node] of this.things.entries()) {
      const shown = logic.shelf.includes(thing);
      node.setEnabled(shown);
      if (!shown) continue;
      const { x, y } = logic.placeOf(thing);
      const right = solving && thing === logic.right;
      node.position.set(x, y + (right ? Math.abs(Math.sin(now * 6)) * 0.3 : 0), WALL - 0.45);
      node.scaling.setAll(right ? 1.15 : 1);
    }
    for (const [thing, { inner, outer }] of this.shadows.entries()) {
      const on = phase !== 'warten' && thing === logic.right;
      outer.setEnabled(on);
      if (!on) continue;
      const { warp } = logic;
      const grown = phase === 'zeigen' ? logic.rounds.share(now) : 1;
      const breath = 1 + Math.sin(now * 3) * 0.04;
      // Breit gezogen und flach, dazu eine wachsende Drehung.
      const wide = 2.3 * breath * (1 + warp * 0.5);
      outer.scaling.set(wide * grown, 2.3 * grown * (1 - warp * 0.55), 0.04);
      inner.rotation.z = logic.tilt * (1 + warp * 4);
    }
    for (const [index, torch] of logic.torches.entries()) this.syncTorch(torch, index, logic, dt);
  }

  private syncTorch(torch: Torch, index: number, logic: SchattenLogic, dt: number): void {
    const { slot } = torch;
    const light = this.lights.get(slot);
    const x = (index - (logic.torches.length - 1) / 2) * 2.6;
    const z = -2;
    light?.cross.position.set(torch.x, torch.y, WALL - 1.3);
    light?.beam.position.set(torch.x, torch.y, WALL - 1.1 - index * 0.02);
    if (light) {
      light.torch.position.set(x + 0.55, 1.25, z + 0.3);
      light.torch.rotation.z = -Math.atan2(torch.x - x, torch.y - 1.2);
      light.torch.rotation.x = 0.35;
    }
    const figure = this.figures.get(slot);
    const solving = logic.rounds.phase === 'loesen';
    figure?.place(x, z, solving ? Math.PI : Math.atan2(torch.x - x, 6));
    figure?.show({ stunned: solving && torch.gain === 0, moving: false }, dt, this.over);
  }
}

export const schattenraten: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Schattenraten(),
};
