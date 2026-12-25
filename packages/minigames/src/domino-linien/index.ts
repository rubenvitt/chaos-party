/**
 * Domino-Linien (MG-128) – Ansicht: langer Spieltisch, die Kamera steht fest davor. Jeder Slot hat
 * Steine in der Form seines Symbols, goldene sind eckig. Fallende Steine kippen in Laufrichtung der
 * Welle; ein Ring liegt um den ersten Stein jeder Reihe. Logik in `logic.ts`.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { walkerFigureState } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  SLOT_COLOR,
  SlotFigure,
  SlotPools,
  buildArena,
  buildProp,
  createCamera,
  mergedPool,
  symbolPool,
  type MinigameStage,
  type NodePool,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { DominoBot } from './bot.ts';
import { DOMINO_LINIEN_INFO as INFO } from './info.ts';
import {
  DOMINO_ARENA as ARENA,
  DOMINO_RULES as R,
  DominoLogic,
  type DominoEvent,
  type Stone,
} from './logic.ts';

/** So lange kippt ein Stein im Bild, und so weit. */
const TIP_S = 0.22;
const TIPPED = 1.3;

const GOLD: readonly PropPart[] = [
  ['box', [0.62, 0.92, 0.2], '#ffc21f', [0, 0.46, 0], { finish: 'metall', emissive: 0.35 }],
];
const START: readonly PropPart[] = [
  ['ring', [1, 0.1], SLOT_COLOR, [0, 0.05, 0], { finish: 'lack', emissive: 0.4, detail: 24 }],
];

class DominoLinien extends KitMinigame<DominoLogic, DominoEvent> {
  private stones: SlotPools | null = null;
  private gold: NodePool<TransformNode> | null = null;
  private readonly starts = new Map<Slot, TransformNode>();

  constructor() {
    super(INFO, 'domino', DominoLogic, DominoBot);
  }

  protected async build(stage: MinigameStage, _logic: DominoLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', ARENA, {
      position: { x: 0, y: 15.5, z: -12.6 },
      target: { x: 0, y: 0, z: 0.7 },
    });
    await buildArena(stage, ARENA, { ort: 'spielzimmer', kulisse: true });
    const shape = { radius: 0.34, depth: 0.2, emissive: 0.12 };
    this.stones = await SlotPools.create(ctx.players, (player) =>
      symbolPool(stage, 'dominostein', player, shape, R.stones),
    );
    this.gold = await mergedPool(stage, 'goldstein', GOLD, R.golds);
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      const start = buildProp(stage, 'startring', START, slot, { slotColor, hidden: true });
      this.starts.set(slot, start);
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: DominoLogic): null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    else if (input.type !== 'pick' && input.button === 'a')
      logic.hold(slot, input.type === 'press');
    return null;
  }

  protected override status(slot: Slot, logic: DominoLogic) {
    if (logic.phase !== 'lay') return undefined;
    const left = logic.layer(slot)?.left ?? 0;
    return left > 0 ? `noch ${left} Steine` : 'Kiste leer';
  }

  protected override banner(logic: DominoLogic) {
    if (logic.phase === 'topple') return 'Und alles kippt!';
    return logic.phaseLeft < 2.5 ? 'Gleich wird angestoßen!' : undefined;
  }

  protected onEvent(event: DominoEvent, fx: Sdk.MinigameFx): void {
    if (event.type === 'stone') fx.sound('tick', { volume: 0.2 });
    else if (event.type === 'topple') fx.sound('go');
    else if (event.type === 'round') fx.sound('whoosh', { volume: 0.5 });
    else {
      const { stone, by, stolen } = event;
      const at = { x: stone.x, y: 0.5, z: stone.z };
      if (stone.slot === null) {
        fx.sound('coin', { volume: 0.7 });
        fx.burst('stars', at, '#ffd43b');
      } else fx.sound('hit', { volume: 0.22, pitch: 1.3 });
      if (stolen) fx.burst('sparkle', at, this.figures.get(by)?.player.color);
    }
  }

  protected sync(dt: number, logic: DominoLogic): void {
    const now = logic.clock.time;
    this.stones?.recycle();
    this.gold?.recycle();
    for (const stone of logic.stones) {
      const pool = stone.slot === null ? this.gold : null;
      const node = pool
        ? pool.acquire(stone.id)
        : stone.slot && this.stones?.acquire(stone.slot, stone.id);
      if (node) this.setStone(node, stone, now);
    }
    this.stones?.sweep();
    this.gold?.sweep();
    for (const layer of logic.layers) {
      const { slot, first, x, z, heading } = layer;
      const start = this.starts.get(slot);
      start?.setEnabled(first !== null);
      if (first) start?.position.set(first.x, 0, first.z);
      const figure = this.figures.get(slot);
      figure?.place(x, z, heading);
      figure?.show(walkerFigureState(layer, now), dt, this.over);
    }
  }

  private setStone(node: TransformNode, stone: Stone, now: number): void {
    node.position.set(stone.x, 0, stone.z);
    // Drehung um y, dann nach vorn gekippt: so fällt er in seine Reihe hinein.
    node.rotation.y = stone.heading;
    const tip = stone.by === null ? 0 : Math.min(1, (now - stone.fallenAt) / TIP_S);
    node.rotation.x = tip * tip * TIPPED;
  }
}

export const dominoLinien: Sdk.MinigameModule = {
  info: INFO,
  create: () => new DominoLinien(),
};
