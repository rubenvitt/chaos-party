/**
 * Laternen-Lichter (MG-127) – Ansicht: Garten bei Nacht, die Kamera folgt der Gruppe. Eine
 * brennende Laterne wirft den Lichtfleck ihres Slots (Farbe und Symbol) auf den Boden. Wird das
 * Licht alt, flackert es und Motten kreisen darum. Logik in `logic.ts`.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { walkerFigureState } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  SlotFigure,
  SlotPools,
  TerritoryView,
  buildArena,
  buildParts,
  buildProp,
  createCamera,
  propPool,
  symbolPool,
  type KitCamera,
  type MinigameStage,
  type NodePool,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { LaternenBot } from './bot.ts';
import { LATERNEN_LICHTER_INFO as INFO } from './info.ts';
import {
  LATERNEN_ARENA as ARENA,
  LATERNEN_RULES as R,
  LaternenLogic,
  type LaternenEvent,
} from './logic.ts';

const MATT = { finish: 'matt', detail: 10 } as const;
/** Höhe des Lichts im Laternenkopf. */
const FLAME_Y = 1.5;

const NIGHT: readonly PropPart[] = [
  [
    'box',
    [R.halfX * 2 + 0.5, 0.04, R.halfZ * 2 + 0.5],
    '#24304f',
    [0, 0.02, 0],
    { finish: 'matt' },
  ],
];
const LAMP: readonly PropPart[] = [
  ['cyl', [0.12, 0.2, 1.2], '#4a4f63', [0, 0.6, 0], MATT],
  ['cyl', [0.74, 0.5, 0.1], '#4a4f63', [0, 1.22, 0], MATT],
  ['cyl', [0.1, 0.86, 0.26], '#4a4f63', [0, 2.12, 0], MATT],
  ['cyl', [0.62, 0.5, 0.72], '#cfe3ff', [0, 1.63, 0], { alpha: 0.25, finish: 'glanz', detail: 10 }],
];
const MOTH: readonly PropPart[] = [-1, 1].map((side): PropPart => {
  const rot = [0, 0, side * 0.7];
  return [
    'ball',
    [0.24, 0.06, 0.2],
    '#d8cfc0',
    [side * 0.1, 0, 0],
    { ...MATT, rot, emissive: 0.35 },
  ];
});

const SOUNDS = { light: 'pop', blow: 'whoosh', trim: 'tick', miss: 'buzz', moths: 'lose' } as const;

class LaternenLichter extends KitMinigame<LaternenLogic, LaternenEvent> {
  private camera: KitCamera | null = null;
  private pools: TerritoryView | null = null;
  private flames: SlotPools | null = null;
  private moths: NodePool<TransformNode> | null = null;

  constructor() {
    super(INFO, 'laterne', LaternenLogic, LaternenBot);
  }

  protected async build(stage: MinigameStage, logic: LaternenLogic, ctx: Sdk.MinigameContext) {
    this.camera = createCamera(stage, 'verfolger', ARENA, { zoom: 1.18 });
    await buildArena(stage, ARENA, { ort: 'teich', kulisse: true });
    buildParts(stage, stage.node('nacht', 'nachtboden', 0), NIGHT, 'nacht', 0);
    const { players } = ctx;
    this.pools = await TerritoryView.create(stage, {
      role: 'lichtfleck',
      cells: logic.spots,
      players,
      y: 0.06,
      size: 2.3,
      warm: 6,
      material: { emissive: 0.55 },
    });
    for (const [index, { x, z }] of logic.spots.entries()) {
      await stage.pace();
      buildProp(stage, 'laterne', LAMP, index, { x, z });
    }
    const flame = { radius: 0.3, depth: 0.3, emissive: 0.95 };
    this.flames = await SlotPools.create(players, (player) =>
      symbolPool(stage, 'laternenlicht', player, flame, 6),
    );
    this.moths = await propPool(stage, 'motte', MOTH, 8);
    for (const player of players) {
      const options = { ringRadius: 0.5 };
      this.figures.set(player.slot, await SlotFigure.create(stage, player, options));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: LaternenLogic): LaternenEvent | null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.handle(slot) : null;
  }

  protected override status(slot: Slot, logic: LaternenLogic) {
    const old = logic.lights.owners.filter((owner, lantern) => {
      return owner === slot && logic.age(lantern) > R.flickerS;
    }).length;
    return old > 0 ? 'Licht flackert!' : undefined;
  }

  protected onEvent(event: LaternenEvent, fx: Sdk.MinigameFx, logic: LaternenLogic): void {
    const volume = event.type === 'miss' ? 0.25 : event.type === 'moths' ? 0.4 : 0.6;
    fx.sound(SOUNDS[event.type], { volume });
    const spot = 'lantern' in event ? logic.spots[event.lantern] : undefined;
    if (!spot) return;
    const at = { x: spot.x, y: FLAME_Y + 0.4, z: spot.z };
    const puff = event.type === 'blow' || event.type === 'moths';
    if (puff) fx.burst('smoke', at, '#9aa3ad');
    else fx.burst('sparkle', at, this.figures.get(event.slot)?.player.color);
  }

  protected sync(dt: number, logic: LaternenLogic): void {
    const now = logic.clock.time;
    this.camera?.follow(logic.lighters, dt);
    this.pools?.sync(logic.lights.owners);
    this.flames?.recycle();
    this.moths?.recycle();
    for (const [lantern, owner] of logic.lights.owners.entries()) {
      const spot = logic.spots[lantern];
      if (owner === 0 || !spot) continue;
      const late = Math.max(0, logic.age(lantern) - R.flickerS) / (R.mothS - R.flickerS);
      const beat = late > 0 ? 0.72 + 0.28 * Math.sin(now * (10 + late * 14)) : 1;
      this.pools?.plate(lantern)?.scaling.setAll(beat);
      const flame = this.flames?.acquire(owner, lantern);
      flame?.position.set(spot.x, FLAME_Y - 0.08, spot.z);
      flame?.scaling.setAll(beat);
      if (late <= 0) continue;
      for (const n of [0, 1]) {
        const angle = now * 5 + n * Math.PI + lantern;
        const reach = 1.3 - late * 0.7;
        const y = FLAME_Y + 0.3 + Math.sin(now * 8 + n) * 0.25;
        const moth = this.moths?.acquire(lantern * 2 + n);
        moth?.position.set(spot.x + Math.cos(angle) * reach, y, spot.z + Math.sin(angle) * reach);
        if (moth) moth.rotation.y = -angle;
      }
    }
    this.flames?.sweep();
    this.moths?.sweep();
    for (const lighter of logic.lighters) {
      const { slot, x, z, heading } = lighter;
      const busy = now < lighter.busyUntil;
      const figure = this.figures.get(slot);
      figure?.place(x, z, heading, 0.04);
      const state = walkerFigureState(lighter, now);
      figure?.show({ stunned: false, dashing: busy, moving: state.moving }, dt, this.over);
    }
  }
}

export const laternenLichter: Sdk.MinigameModule = {
  info: INFO,
  create: () => new LaternenLichter(),
};
