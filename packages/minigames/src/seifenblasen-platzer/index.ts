/**
 * Seifenblasen-Platzer (MG-007) – Ansicht: Bad von der Seite. Aus einer langen Wanne steigen
 * Blasen in Slot-Farbe mit dem Slot-Symbol darin (goldene tragen einen Stern-Kranz), davor
 * schwebt je Platz ein Zielring. Die Figuren stehen vor der Wanne; wer eine fremde Blase
 * erwischt, steckt selbst in einer.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  NodePool,
  SLOT_COLOR,
  SlotFigure,
  buildArena,
  buildParts,
  buildProp,
  createCamera,
  placeProp,
  symbolMesh,
  type MinigameStage,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { BlasenBot } from './bot.ts';
import { SEIFENBLASEN_PLATZER_INFO as INFO } from './info.ts';
import { BLASEN_RULES as R, BlasenLogic, type BlasenEvent } from './logic.ts';

const ARENA = arenaLayout({ form: 'eckig', halfX: R.halfX + 1, halfZ: 1.6 });
/** Höhe der Spielwand über dem Boden (die Wanne verdeckt den Anfang) und ihre Tiefe. */
const WALL_Y = 1.1;
const WALL_Z = 1;
const GOLD = '#ffc933';
const FILM = { alpha: 0.42, emissive: 0.35, finish: 'glanz', detail: 18 } as const;

const TUB: readonly PropPart[] = [
  ['box', [R.halfX * 2 + 1.4, 1, 1.5], '#ffffff', [0, 0.5, WALL_Z], { finish: 'glanz' }],
  ['box', [R.halfX * 2 + 1.8, 0.2, 1.9], '#e6f2f8', [0, 1.05, WALL_Z], { finish: 'glanz' }],
  ...Array.from({ length: 13 }, (_, n): PropPart => {
    const at = [(n - 6) * 1.15, 1.2, WALL_Z - 0.1 + (n % 2) * 0.3];
    return [
      'ball',
      [1.2, 0.7 + (n % 3) * 0.15, 1.1],
      '#f4fbff',
      at,
      { finish: 'matt', detail: 10 },
    ];
  }),
];
const TILES: readonly PropPart[] = [
  ['box', [22, 11, 0.2], '#8fd3e8', [0, 5, 3], { finish: 'lack' }],
  ...[2.2, 4.4, 6.6, 8.8].map((y): PropPart => ['box', [22, 0.06, 0.06], '#e6f6fb', [0, y, 2.88]]),
  ...Array.from({ length: 9 }, (_, n): PropPart => {
    return ['box', [0.06, 11, 0.06], '#e6f6fb', [(n - 4) * 2.4, 5, 2.88]];
  }),
];
/** Blase mit Radius 1 (wird skaliert), Glanzpunkt oben links. */
const film = (color: string): readonly PropPart[] => [
  ['ball', [2], color, [], FILM],
  ['ball', [0.4, 0.28, 0.1], '#ffffff', [-0.45, 0.5, -0.78], { emissive: 0.9, detail: 8 }],
];
const AIM: readonly PropPart[] = [
  ['ring', [0.95, 0.12], SLOT_COLOR, [], { emissive: 0.5, detail: 28, rot: [Math.PI / 2] }],
  ['ball', [0.2], '#ffffff', [], { emissive: 0.9, detail: 8 }],
  ['cyl', [0.03, 0.1, 0.9], '#d9a441', [0.32, -0.32, -0.15], { rot: [0, 0, 0.785] }],
];
const TRAP: readonly PropPart[] = [['ball', [2.2, 2.4, 2.2], '#bfe9ff', [], FILM]];

interface Station {
  readonly aim: TransformNode;
  readonly trap: TransformNode;
}

class SeifenblasenPlatzer extends KitMinigame<BlasenLogic, BlasenEvent> {
  private readonly stations = new Map<Slot, Station>();
  /** Vorrat je Farbe; 0 = golden. */
  private readonly pools = new Map<number, NodePool<TransformNode>>();

  constructor() {
    super(INFO, 'blasen', BlasenLogic, BlasenBot);
  }

  protected async build(stage: MinigameStage, _logic: BlasenLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'seite', ARENA, { zoom: 0.72, targetY: 4.2 });
    await buildArena(stage, ARENA, { ort: 'bad' });
    buildParts(stage, stage.node('wanne'), TUB, 'wanne', 0);
    buildParts(stage, stage.node('fliesen'), TILES, 'fliesen', 0);
    const rim = { y: 1.15, z: WALL_Z - 0.2, scale: 1.6 };
    placeProp(stage, 'quietscheente', { ...rim, x: -R.halfX - 0.3, turn: 2.6 });
    placeProp(stage, 'seifenstueck', { ...rim, x: R.halfX + 0.3, turn: 0.4 });
    await stage.pace();
    for (const player of ctx.players) {
      const { slot, color, symbol } = player;
      this.pools.set(slot, new NodePool(() => createBubble(stage, color, symbol)));
      this.figures.set(slot, await SlotFigure.create(stage, player, { ringRadius: 0.5 }));
      this.stations.set(slot, {
        aim: buildProp(stage, 'zielring', AIM, slot, { slotColor: color }),
        trap: buildProp(stage, 'fangblase', TRAP, slot, { hidden: true }),
      });
    }
    this.pools.set(0, new NodePool(() => createBubble(stage, GOLD, '★')));
    for (const [key, pool] of this.pools) await pool.warm(stage, key === 0 ? 1 : 4);
  }

  protected input(slot: Slot, input: MinigameInput, logic: BlasenLogic): BlasenEvent | null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.poke(slot) : null;
  }

  protected override status(slot: Slot, logic: BlasenLogic) {
    const who = logic.aimer(slot);
    return who && logic.isTrapped(who) ? 'eingeschlossen' : undefined;
  }

  protected override banner(logic: BlasenLogic) {
    return logic.clock.finale ? 'Schaumparty!' : undefined;
  }

  protected onEvent(event: BlasenEvent, fx: Sdk.MinigameFx): void {
    if (event.type === 'finale') {
      fx.sound('buzz');
      return;
    }
    if (event.type === 'miss') {
      fx.sound('tick', { volume: 0.4, pitch: 0.7 });
      return;
    }
    if (event.type === 'spawn') return;
    const { bubble } = event;
    this.pools.get(bubble.owner ?? 0)?.release(bubble.id);
    if (event.type === 'gone') return;
    const at = { x: bubble.x, y: bubble.y + WALL_Y, z: WALL_Z };
    if (event.type === 'trapped') {
      fx.sound('hit', { pitch: 0.8 });
      fx.burst('splash', at);
      return;
    }
    const gold = bubble.owner === null;
    fx.sound(gold ? 'score' : 'pop', { pitch: 0.8 + bubble.points * 0.15 });
    fx.burst(gold ? 'sparkle' : 'splash', at, gold ? GOLD : undefined);
  }

  protected sync(dt: number, logic: BlasenLogic): void {
    const now = logic.clock.time;
    if (this.over) for (const pool of this.pools.values()) pool.releaseAll();
    for (const bubble of this.over ? [] : logic.bubbles) {
      const node = this.pools.get(bubble.owner ?? 0)?.acquire(bubble.id);
      node?.position.set(bubble.x, bubble.y + WALL_Y, WALL_Z);
      const wobble = Math.sin(now * 6 + bubble.phase) * 0.04;
      const r = bubble.radius;
      node?.scaling.set(r * (1 + wobble), r * (1 - wobble), r);
    }
    for (const [index, who] of logic.aimers.entries()) {
      const { slot, x, y } = who;
      const station = this.stations.get(slot);
      const trapped = logic.isTrapped(who);
      station?.aim.position.set(x, y + WALL_Y, WALL_Z - 1);
      station?.aim.setEnabled(!trapped && !this.over);
      // Die Figur läuft unter ihrem Zielring mit, jede in ihrer eigenen Reihe.
      const z = -0.5 - index * 0.35;
      const lift = trapped && !this.over ? 0.5 + Math.sin(now * 4) * 0.15 : 0;
      const figure = this.figures.get(slot);
      figure?.place(x, z, who.stickX > 0.2 ? 0.9 : who.stickX < -0.2 ? -0.9 : 0, lift);
      const moving = !trapped && Math.abs(who.stickX) > 0.2;
      figure?.show({ stunned: trapped, moving }, dt, this.over);
      station?.trap.setEnabled(trapped && !this.over);
      station?.trap.position.set(x, lift + 0.95, z);
    }
  }
}

/** Blase mit Symbol: Farbe und Form sagen, wem sie gehört. */
function createBubble(stage: MinigameStage, color: string, symbol: string): TransformNode {
  const bubble = buildProp(stage, 'seifenblase', film(color), stage.count);
  const mark = symbolMesh(stage.scene, stage.name('blasensymbol', stage.count), symbol, 0.55);
  stage.add(mark, color, { emissive: 0.6, parent: bubble }).position.z = -1.05;
  if (mark.material) mark.material.backFaceCulling = false;
  return bubble;
}

export const seifenblasenPlatzer: Sdk.MinigameModule = {
  info: INFO,
  create: () => new SeifenblasenPlatzer(),
};
