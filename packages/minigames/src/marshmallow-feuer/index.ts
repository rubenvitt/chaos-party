/**
 * Marshmallow-Feuer (MG-054) – Ansicht: Waldlichtung, vier Glutschalen im Halbkreis. Der Spieß
 * zeigt zur Kamera, darum sind immer alle vier Seiten zu sehen, die untere liegt über der Glut.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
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
import { GlutBot } from './bot.ts';
import { MARSHMALLOW_FEUER_INFO as INFO } from './info.ts';
import { GLUT_RULES as R, GlutLogic, type Griller, type GlutEvent } from './logic.ts';

const CLEARING = arenaLayout({ form: 'rund', radius: 5.6 });
const EMBER = '#ff3d00';
const MATT = { finish: 'matt', detail: 14 } as const;
const LACK = { finish: 'lack', detail: 16 } as const;
/** Bräunungsstufen einer Seite: ab diesem Wert diese Farbe. */
const TONES = [
  { role: 'seite-roh', from: 0, color: '#fffaf2' },
  { role: 'seite-hell', from: 36, color: '#efc276' },
  { role: 'seite-gold', from: R.gold, color: '#dc7d17' },
  { role: 'seite-dunkel', from: R.ideal + R.idealSpan * 0.6, color: '#7d3a14' },
  { role: 'seite-kohle', from: R.burnt, color: '#241c1e' },
] as const;

const BOWL: readonly PropPart[] = [
  ['cyl', [2, 1.4, 0.4], '#6d7480', [0, 0.2, 0], { ...MATT, detail: 20 }],
  ['ring', [2, 0.2], SLOT_COLOR, [0, 0.4, 0], { ...LACK, detail: 24 }],
  ['disc', [1.85], '#3a2a2a', [0, 0.41, 0], { detail: 24 }],
  // Baumstumpf hinter der Schale, damit die Figur über den Marshmallow schaut.
  ['cyl', [1.2, 1.35, 1.5], '#8a5a3c', [0, 0.75, 2.1], MATT],
];
const EMBERS: readonly PropPart[] = [
  ['ball', [1.2, 0.4, 1], EMBER, [0, 0, 0], { ...MATT, emissive: 0.45 }],
  ['ball', [0.5, 0.36, 0.5], '#ff9f1c', [0.4, 0.06, -0.25], { ...MATT, emissive: 0.5 }],
  ['ball', [0.5, 0.32, 0.5], '#ff9f1c', [-0.42, 0.05, -0.2], { ...MATT, emissive: 0.5 }],
];
const FLARE: readonly PropPart[] = [
  ['cyl', [0.02, 0.9, 1.7], '#ff8a1f', [0, 0.85, 0], { ...LACK, emissive: 0.9 }],
  ['cyl', [0.02, 0.55, 1.2], '#ffe14d', [0, 0.65, -0.3], { ...LACK, emissive: 1 }],
];
const SPIT: readonly PropPart[] = [
  ['cyl', [0.09, 0.09, 2.6], '#7a5230', [0, 0, 1], { ...MATT, rot: [1.57] }],
  ['cyl', [0.86, 0.86, 0.9], '#fffaf2', [0, 0, 0], { ...MATT, detail: 20, rot: [1.57] }],
];
const side = (color: string): readonly PropPart[] => [
  ['box', [0.86, 0.3, 0.98], color, [0, -0.46, 0], { finish: 'matt' }],
];

interface Grill {
  readonly x: number;
  readonly z: number;
  readonly spit: TransformNode;
  readonly embers: TransformNode;
  readonly flare: TransformNode;
  /** Je Seite ein Knoten pro Bräunungsstufe, genau einer ist sichtbar. */
  readonly sides: readonly (readonly TransformNode[])[];
}

class MarshmallowFeuer extends KitMinigame<GlutLogic, GlutEvent> {
  private readonly grills = new Map<Slot, Grill>();

  constructor() {
    super(INFO, 'glut', GlutLogic, GlutBot);
  }

  protected async build(stage: MinigameStage, _logic: GlutLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'seite', CLEARING, { zoom: 0.66, targetY: 1.75 });
    await buildArena(stage, CLEARING, { ort: 'wald', kulisse: true });
    const count = ctx.players.length;
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const across = index - (count - 1) / 2;
      const [x, z] = [across * 2.75, -1.2 + Math.abs(across) * 0.55];
      await stage.pace();
      buildProp(stage, 'glutschale', BOWL, slot, { x, z, slotColor });
      const spit = buildProp(stage, 'marshmallow', SPIT, slot, { x, y: 1.6, z });
      const sides = Array.from({ length: R.sides }, (_, n) =>
        TONES.map(({ role, color }) => {
          const node = buildProp(stage, role, side(color), `${String(slot)}-${String(n)}`, {
            parent: spit,
            hidden: true,
          });
          node.rotation.z = (-n / R.sides) * Math.PI * 2;
          return node;
        }),
      );
      const embers = buildProp(stage, 'glut', EMBERS, slot, { x, y: 0.42, z });
      const flare = buildProp(stage, 'stichflamme', FLARE, slot, { x, y: 0.45, z, hidden: true });
      this.grills.set(slot, { x, z, spit, embers, flare, sides });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: GlutLogic) {
    if (input.type !== 'press' && input.type !== 'release') return null;
    return input.button === 'a' ? logic.blow(slot, input.type === 'press') : null;
  }

  protected override status(slot: Slot, logic: GlutLogic) {
    return logic.griller(slot)?.flaring ? 'Stichflamme!' : undefined;
  }

  protected onEvent({ type, slot, points }: GlutEvent, fx: Sdk.MinigameFx): void {
    const grill = this.grills.get(slot);
    const at = { x: grill?.x ?? 0, y: 1.8, z: grill?.z ?? 0 };
    switch (type) {
      case 'gold': {
        fx.sound('pop', { volume: 0.4, pitch: 1.4 });
        fx.burst('sparkle', at);
        return;
      }
      case 'burnt': {
        fx.sound('buzz', { volume: 0.4 });
        fx.burst('smoke', at, '#2b2426');
        return;
      }
      case 'flare': {
        fx.sound('whoosh', { pitch: 0.6 });
        return;
      }
      case 'serve': {
        const great = (points ?? 0) >= R.points.perfect * R.sides;
        fx.sound(great ? 'cheer' : 'coin', { volume: 0.6 });
        fx.burst(great ? 'stars' : 'confetti', at);
      }
    }
  }

  protected sync(dt: number, logic: GlutLogic): void {
    for (const me of logic.grillers) this.syncOne(me, logic.clock.time, dt);
  }

  private syncOne(me: Griller, now: number, dt: number): void {
    const grill = this.grills.get(me.slot);
    const figure = this.figures.get(me.slot);
    if (!grill || !figure) return;
    const { x, z, spit, embers, flare, sides } = grill;
    // Der neue Marshmallow senkt sich von oben über die Glut.
    const wait = Math.max(0, me.readyAt - now) / R.nextS;
    spit.position.y = 1.6 + wait * 1.6;
    spit.rotation.z = me.marshmallow.turn * Math.PI * 2;
    for (const [n, tones] of sides.entries()) {
      const brown = me.marshmallow.sides[n] ?? 0;
      const tone = TONES.findLastIndex(({ from }) => brown >= from);
      for (const [index, node] of tones.entries()) node.setEnabled(index === tone);
    }
    const heat = Math.min(1, me.heat);
    embers.scaling.set(0.7 + heat * 0.7, 0.5 + heat * (1.5 + Math.sin(now * 25) * 0.2), 0.7 + heat);
    flare.setEnabled(me.flaring && !this.over);
    flare.scaling.y = 1 + Math.sin(now * 32) * 0.15;
    const blowing = me.blowSince !== null && !this.over;
    figure.place(x, z + 2.1 - (blowing ? 0.18 : 0), Math.PI, 1.5);
    figure.show({ stunned: me.flaring, dashing: blowing, moving: false }, dt, this.over);
  }
}

export const marshmallowFeuer: Sdk.MinigameModule = {
  info: INFO,
  create: () => new MarshmallowFeuer(),
};
