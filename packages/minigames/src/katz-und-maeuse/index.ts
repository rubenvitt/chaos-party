/**
 * Katz und Mäuse (MG-161) – Ansicht: Küchenboden von oben, zwei Mauselöcher in den Ecken. Käse
 * stapelt sich auf dem Kopf, wer gefangen ist, steckt im Wollknäuel.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, isDashing, isMoving } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  compactPool,
  createCamera,
  type MinigameStage,
  type NodePool,
  type PropPart,
  SLOT_COLOR,
  SlotFigure,
  SoloMinigame,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { CatBot } from './bot.ts';
import { KATZ_UND_MAEUSE_INFO as INFO } from './info.ts';
import { CAT_RULES as R, CatLogic, type CatEvent, type Runner } from './logic.ts';

const FIELD = arenaLayout({ form: 'eckig', halfX: R.halfX, halfZ: R.halfZ });
const MATT = { finish: 'matt', detail: 16 } as const;
const LACK = { finish: 'lack', detail: 18 } as const;
const CAT = 1.3;
const MOUSE = 0.8;

const HOLE: readonly PropPart[] = [
  ['disc', [R.holeR * 2.1], '#4a3428', [0, 0.05, 0], { ...MATT, detail: 32 }],
  ['ring', [R.holeR * 2.1, 0.16], '#ffd43b', [0, 0.07, 0], { ...LACK, detail: 32, emissive: 0.3 }],
];
const TILES: readonly PropPart[] = [-2, -1, 0, 1, 2].flatMap((n): PropPart[] =>
  [-1, 0, 1].map((m): PropPart => {
    return ['box', [1.3, 0.03, 1.3], '#e9cfa3', [n * 2.7, 0.03, m * 2.7], MATT];
  }),
);
const CHEESE: readonly PropPart[] = [
  ['cyl', [0.8, 0.8, 0.34], '#ffcf33', [0, 0.17, 0], { ...LACK, detail: 3, emissive: 0.25 }],
  ['ball', [0.16], '#e09a1a', [0.12, 0.34, 0.1], MATT],
  ['ball', [0.13], '#e09a1a', [-0.12, 0.34, -0.06], MATT],
];
const YARN: readonly PropPart[] = [
  ['ball', [1.35, 1.1, 1.35], '#e8574d', [0, 0.5, 0], MATT],
  ['ring', [1.4, 0.09], '#ffb3a8', [0, 0.5, 0], { ...MATT, rot: [0.5, 0, 0.3] }],
  ['ring', [1.4, 0.09], '#ffb3a8', [0, 0.5, 0], { ...MATT, rot: [-0.7, 0, 0.6] }],
  ['ring', [1.4, 0.09], '#c93f36', [0, 0.5, 0], { ...MATT, rot: [0.2, 0, -0.9] }],
];
/** Ohren und Schwanz, im Blick +z. */
const CAT_SUIT: readonly PropPart[] = [
  ['cyl', [0, 0.5, 0.55], SLOT_COLOR, [-0.42, 2.25, 0], { ...LACK, detail: 4 }],
  ['cyl', [0, 0.5, 0.55], SLOT_COLOR, [0.42, 2.25, 0], { ...LACK, detail: 4 }],
  ['cyl', [0.16, 0.22, 1.5], SLOT_COLOR, [0, 0.95, -0.85], { ...LACK, rot: [-0.7] }],
];
const MOUSE_SUIT: readonly PropPart[] = [
  ['ball', [0.62, 0.62, 0.16], '#ffb3c6', [-0.42, 1.55, 0], LACK],
  ['ball', [0.62, 0.62, 0.16], '#ffb3c6', [0.42, 1.55, 0], LACK],
  ['cyl', [0.05, 0.12, 0.9], '#ffb3c6', [0, 0.25, -0.7], { ...LACK, rot: [-1.35] }],
];
const PAW: readonly PropPart[] = [
  ['ring', [1.9, 0.12], SLOT_COLOR, [0, 0.08, 0], { ...LACK, detail: 28, emissive: 0.4 }],
];

class KatzUndMaeuse extends SoloMinigame<CatLogic, CatEvent> {
  private readonly suits = new Map<Slot, TransformNode>();
  private readonly yarn = new Map<Slot, TransformNode>();
  private cheeses: NodePool<TransformNode> | null = null;
  private loads: NodePool<TransformNode> | null = null;
  private paw: TransformNode | null = null;

  constructor() {
    super(INFO, 'katz', CatLogic, CatBot);
  }

  protected async build(stage: MinigameStage, logic: CatLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'draufsicht', FIELD, { zoom: 0.86 });
    await buildArena(stage, FIELD, { ort: 'kueche', kulisse: true });
    buildProp(stage, 'fliesen', TILES, 0, { compact: true });
    for (const [n, { x, z }] of R.holes.entries()) buildProp(stage, 'mauseloch', HOLE, n, { x, z });
    this.cheeses = await compactPool(stage, 'kaesestueck', CHEESE, R.cheeses);
    this.loads = await compactPool(stage, 'kaeselast', CHEESE, 9, { scale: 0.75 });
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      const solo = logic.isSolo(slot);
      await stage.pace();
      const look = { slotColor, scale: solo ? CAT : MOUSE, compact: true };
      const suit = solo ? CAT_SUIT : MOUSE_SUIT;
      this.suits.set(slot, buildProp(stage, solo ? 'katze' : 'maus', suit, slot, look));
      if (solo) this.paw = buildProp(stage, 'sprungbereit', PAW, slot, { slotColor });
      else
        this.yarn.set(
          slot,
          buildProp(stage, 'knaeuel', YARN, slot, { hidden: true, compact: true }),
        );
      const badgeHeight = solo ? 3.4 : 2.6;
      const figure = await SlotFigure.create(stage, player, { ringRadius: 0.5, badgeHeight });
      figure.root.scaling.scaleInPlace(solo ? CAT : MOUSE);
      this.figures.set(slot, figure);
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: CatLogic) {
    if (input.type === 'move') return logic.setStick(slot, input.x, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.dash(slot) : null;
  }

  protected override status(slot: Slot, logic: CatLogic) {
    const who = logic.runner(slot);
    if (!who || who === logic.cat) return undefined;
    if (logic.isTrapped(who)) return 'im Knäuel';
    return who.cheese > 0 ? `trägt ${String(who.cheese)} Käse` : undefined;
  }

  protected onEvent(event: CatEvent, fx: Sdk.MinigameFx, logic: CatLogic): void {
    const { who } = event;
    const at = { x: who.x, y: 0.7, z: who.z };
    switch (event.type) {
      case 'dash': {
        fx.sound('whoosh', { volume: 0.4, pitch: who === logic.cat ? 0.7 : 1.5 });
        return;
      }
      case 'bite': {
        fx.sound('pop', { volume: 0.4, pitch: 1 + who.cheese * 0.15 });
        return;
      }
      case 'home': {
        fx.sound('coin');
        fx.burst('sparkle', at, '#ffcf33');
        return;
      }
      case 'caught': {
        fx.sound('hit');
        fx.burst('impact', at, '#e8574d');
        fx.shake(0.15);
        return;
      }
      case 'freed':
      case 'loose': {
        fx.sound('pop', { pitch: 0.8 });
        fx.burst('confetti', at, '#e8574d');
      }
    }
  }

  protected sync(dt: number, logic: CatLogic): void {
    const now = logic.clock.time;
    const lying = new Set<number>();
    for (const { id, readyAt, x, z } of logic.cheeses) {
      if (now < readyAt) continue;
      lying.add(id);
      this.cheeses?.acquire(id).position.set(x, 0.05, z);
    }
    this.cheeses?.retain(lying);
    const carried = new Set<number>();
    for (const who of logic.runners) this.syncOne(who, dt, logic, carried);
    this.loads?.retain(carried);
    const { cat } = logic;
    this.paw?.setEnabled(now >= cat.dashReadyAt && !this.over);
    this.paw?.position.set(cat.x, 0, cat.z);
  }

  private syncOne(who: Runner, dt: number, logic: CatLogic, carried: Set<number>): void {
    const { heading, slot, x, z } = who;
    const now = logic.clock.time;
    const trapped = logic.isTrapped(who) && !this.over;
    const leap = isDashing(who, now) && who === logic.cat ? 0.5 : 0;
    const figure = this.figures.get(slot);
    figure?.place(x, z, this.over ? Math.PI : heading, leap);
    figure?.show({ stunned: trapped, dashing: leap > 0, moving: isMoving(who) }, dt, this.over);
    const suit = this.suits.get(slot);
    suit?.position.set(x, leap, z);
    if (suit) suit.rotation.y = this.over ? Math.PI : heading;
    const yarn = this.yarn.get(slot);
    yarn?.setEnabled(trapped);
    yarn?.position.set(x, 0, z);
    if (yarn && trapped) yarn.rotation.y = Math.sin(now * 9) * 0.35;
    for (let n = 0; n < who.cheese; n++) {
      carried.add(slot * 10 + n);
      this.loads?.acquire(slot * 10 + n).position.set(x, 1.5 + n * 0.28, z);
    }
  }
}

export const katzUndMaeuse: Sdk.MinigameModule = {
  info: INFO,
  create: () => new KatzUndMaeuse(),
};
