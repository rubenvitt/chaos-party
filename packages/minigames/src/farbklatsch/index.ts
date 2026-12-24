/**
 * Farbklatsch (MG-044) – Ansicht: eine Staffelei auf dem Dachboden. Auf die Leinwand klatscht ein
 * Klecks mit so vielen Tropfen wie die Nummer des Platzes (Farbe allein trägt nie Information),
 * darauf ein weißes Schild mit einem Zeichen. Wer falsch liegt, hat Farbe im Gesicht.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildParts,
  buildProp,
  createCamera,
  KitMinigame,
  type MinigameStage,
  type PropPart,
  SLOT_COLOR,
  SlotFigure,
  symbolMesh,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { KlecksBot } from './bot.ts';
import { FARBKLATSCH_INFO as INFO } from './info.ts';
import {
  KLECKS_RULES as R,
  KlecksLogic,
  ownerOf,
  type KlecksEvent,
  type Owner,
  type Painter,
} from './logic.ts';

const ATTIC = arenaLayout({ form: 'eckig', halfX: 6, halfZ: 3.2 });
const LANE = 2.8;
const FRONT = -1.7;
/** Mitte der Leinwand. */
const CANVAS = { y: 3.1, z: 2.4 } as const;
const WOOD = '#a86f3f';
const DARK = '#2a2f45';
/** Klecks, der niemandem gehört. */
const NOBODY = '#6a3fa0';
const MATT = { finish: 'matt', detail: 24 } as const;
const LACK = { finish: 'lack', detail: 20 } as const;

const EASEL: readonly PropPart[] = [
  ['box', [5.5, 4.3, 0.16], WOOD, [0, CANVAS.y, CANVAS.z + 0.16], MATT],
  ['box', [5, 3.8, 0.14], '#fffaf0', [0, CANVAS.y, CANVAS.z + 0.06], MATT],
  ['box', [0.22, 5.4, 0.22], WOOD, [-1.9, 2.4, 2.8], { ...MATT, rot: [0, 0, -0.1] }],
  ['box', [0.22, 5.4, 0.22], WOOD, [1.9, 2.4, 2.8], { ...MATT, rot: [0, 0, 0.1] }],
];
/** Großer Klecks mit `drops` einzelnen Tropfen darunter, flach auf der Leinwand. */
const splatParts = (drops: number): readonly PropPart[] => [
  ['ball', [2.5, 2.3, 0.3], SLOT_COLOR, [0, 0.35, 0], LACK],
  ...[0.4, 1.5, 2.5, 3.7, 4.9, 5.8].map((a, n): PropPart => {
    const size = 0.85 + (n % 3) * 0.16;
    const at = [Math.cos(a) * 1.15, 0.35 + Math.sin(a) * 1.05, 0];
    return ['ball', [size, size, 0.26], SLOT_COLOR, at, LACK];
  }),
  ...Array.from({ length: drops }, (_, n): PropPart => {
    const at = [(n - (drops - 1) / 2) * 0.62, -1.5, 0];
    return ['ball', [0.4, 0.5, 0.24], SLOT_COLOR, at, LACK];
  }),
];
const PLATE: readonly PropPart[] = [
  ['cyl', [1.35, 1.35, 0.08], '#ffffff', [0, 0, 0], { ...MATT, rot: [Math.PI / 2, 0, 0] }],
];
/** Zeichen für „niemand“: ein Kreuz, das kein Platz trägt. */
const CROSS: readonly PropPart[] = [
  ...PLATE,
  ['box', [0.85, 0.2, 0.06], DARK, [0, 0, -0.06], { rot: [0, 0, Math.PI / 4] }],
  ['box', [0.85, 0.2, 0.06], DARK, [0, 0, -0.06], { rot: [0, 0, -Math.PI / 4] }],
];
/** Gesichtsfarbe: das neutrale Violett, damit sie keinem Platz gehört. */
const FACE: readonly PropPart[] = [
  ['ball', [0.7, 0.62, 0.3], NOBODY, [0, 0, 0], LACK],
  ['ball', [0.3, 0.34, 0.2], NOBODY, [-0.36, -0.12, 0.05], LACK],
  ['ball', [0.26, 0.4, 0.2], NOBODY, [0.3, -0.28, 0.05], LACK],
];

class Farbklatsch extends KitMinigame<KlecksLogic, KlecksEvent> {
  private readonly splats = new Map<Owner, TransformNode>();
  private readonly signs = new Map<Owner, TransformNode>();
  private readonly faces = new Map<Slot, TransformNode>();

  constructor() {
    super(INFO, 'klecks', KlecksLogic, KlecksBot);
  }

  protected async build(stage: MinigameStage, _logic: KlecksLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', ATTIC, {
      position: { x: 0, y: 5.4, z: -13 },
      target: { x: 0, y: 2, z: 0.4 },
    });
    await buildArena(stage, ATTIC, { ort: 'dachboden', kulisse: true });
    buildParts(stage, stage.node('staffelei'), EASEL, 'staffelei', 0);
    const hung = { ...CANVAS, hidden: true };
    this.splats.set(
      0,
      buildProp(stage, 'klecks', splatParts(0), 0, { ...hung, slotColor: NOBODY }),
    );
    this.signs.set(0, buildProp(stage, 'zeichenschild', CROSS, 0, { ...hung }));
    for (const player of ctx.players) {
      const { slot, color: slotColor, symbol } = player;
      await stage.pace();
      this.splats.set(
        slot,
        buildProp(stage, 'klecks', splatParts(slot), slot, { ...hung, slotColor }),
      );
      const sign = buildProp(stage, 'zeichenschild', PLATE, slot, { ...hung });
      const mark = symbolMesh(stage.scene, stage.name('zeichen', slot), symbol, 0.42);
      stage.add(mark, DARK, { parent: sign }).position.z = -0.07;
      if (mark.material) mark.material.backFaceCulling = false;
      this.signs.set(slot, sign);
      this.faces.set(slot, buildProp(stage, 'farbgesicht', FACE, slot, { hidden: true }));
      this.figures.set(slot, await SlotFigure.create(stage, player, { ringRadius: 0.7 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: KlecksLogic): KlecksEvent | null {
    return input.type === 'press' ? logic.answer(slot, input.button === 'a') : null;
  }

  protected override status(slot: Slot, logic: KlecksLogic) {
    const painter = logic.painter(slot);
    if (!painter) return undefined;
    if (logic.clock.time < painter.blindUntil) return 'Farbe im Auge';
    return painter.streak >= 3 ? `Serie ${String(painter.streak)}` : undefined;
  }

  protected override banner(logic: KlecksLogic) {
    return logic.clock.finale ? 'Jetzt zählt das ZEICHEN!' : 'Es zählt die FARBE!';
  }

  protected onEvent(event: KlecksEvent, fx: Sdk.MinigameFx): void {
    switch (event.type) {
      case 'splat': {
        fx.sound('splash', { volume: 0.5, pitch: 0.8 });
        return;
      }
      case 'flip': {
        fx.sound('go');
        fx.burst('confetti', { x: 0, y: CANVAS.y, z: CANVAS.z - 0.5 });
        fx.shake(0.2);
        return;
      }
      case 'right': {
        fx.sound(event.own ? 'coin' : 'pop', { volume: event.own ? 0.7 : 0.35 });
        if (event.own || event.bonus) {
          fx.burst(event.bonus ? 'stars' : 'sparkle', this.headOf(event.slot));
        }
        return;
      }
      case 'wrong': {
        fx.sound('bump', { volume: 0.6 });
        fx.burst('splash', this.headOf(event.slot), NOBODY);
      }
    }
  }

  private headOf(slot: Slot) {
    const at = this.figures.get(slot)?.root.position;
    return { x: at?.x ?? 0, y: 1.6, z: (at?.z ?? 0) - 0.5 };
  }

  protected sync(dt: number, logic: KlecksLogic): void {
    const { splat } = logic;
    const now = logic.clock.time;
    const shown = splat && !this.over ? splat : null;
    // Klatscht groß auf und zieht sich zusammen.
    const age = shown ? now - shown.at : 0;
    const size = 1 + Math.max(0, 0.16 - age) * 2.4;
    const byColor = shown?.rule === 'farbe';
    for (const [owner, node] of this.splats) {
      node.setEnabled(owner === shown?.color);
      node.scaling.set(size, size, 1);
    }
    for (const [owner, node] of this.signs) {
      node.setEnabled(owner === shown?.sign);
      node.position.set(0, CANVAS.y + 0.35, CANVAS.z - 0.24);
      // Was gerade zählt, ist größer.
      node.scaling.setAll(byColor ? 0.85 : 1.35);
    }
    for (const [index, painter] of logic.painters.entries()) {
      this.syncPainter(painter, index, logic, dt);
    }
  }

  private syncPainter(painter: Painter, index: number, logic: KlecksLogic, dt: number): void {
    const now = logic.clock.time;
    const x = (index - (logic.painters.length - 1) / 2) * LANE;
    const since = now - painter.answeredAt;
    const own = logic.splat && ownerOf(logic.splat) === painter.slot;
    const height = painter.right && since < 0.35 ? (own ? 0.7 : 0.25) : 0;
    const hop = Math.sin((Math.min(since, 0.35) / 0.35) * Math.PI) * height;
    const blind = now < painter.blindUntil;
    const figure = this.figures.get(painter.slot);
    figure?.place(x, FRONT, Math.PI, hop);
    figure?.show({ stunned: blind, dashing: hop > 0.3, moving: false }, dt, this.over);
    const face = this.faces.get(painter.slot);
    face?.setEnabled(blind && !this.over);
    const slide = blind ? (1 - (painter.blindUntil - now) / R.blindS) * 0.25 : 0;
    face?.position.set(x, 1.2 - slide, FRONT - 0.55);
  }
}

export const farbklatsch: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Farbklatsch(),
};
