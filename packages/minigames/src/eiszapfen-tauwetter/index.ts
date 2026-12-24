/**
 * Eiszapfen-Tauwetter (MG-019) – Ansicht: Eishöhle schräg von oben, eigene kalte Farben. Ein
 * wachsender Schatten zeigt das Feld, dann saust der Zapfen herunter und bleibt als Eisblock mit
 * Spitze stecken. Kristalle leuchten.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, heartsText, walkerFigureState } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  SlotFigure,
  buildArena,
  buildParts,
  createCamera,
  propPool,
  type MinigameStage,
  type NodePool,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { HoehleBot } from './bot.ts';
import { EISZAPFEN_TAUWETTER_INFO as INFO } from './info.ts';
import {
  CAVE,
  HOEHLE_RULES as R,
  HoehleLogic,
  cellCenter,
  type Caver,
  type HoehleEvent,
} from './logic.ts';

const ARENA = arenaLayout({ form: 'eckig', halfX: CAVE.halfX, halfZ: CAVE.halfZ });
const ICE = '#a8e4ff';
const ROCK = '#4a5b84';
const DROP_FROM = 11;
const MATT = { finish: 'matt', detail: 7 } as const;

/** Eisboden im Raster, dahinter und an den Seiten die Höhlenwand mit Zapfen und Schnee. */
const CAVERN: readonly PropPart[] = [
  // Eine helle Platte, darauf nur die dunklen Felder: halb so viele Teile wie ein Feld je Kachel.
  ['box', [CAVE.halfX * 2, 0.04, CAVE.halfZ * 2], '#dff5ff', [0, 0, 0], { finish: 'glanz' }],
  ...Array.from({ length: Math.floor((R.cols * R.rows) / 2) }, (_, n): PropPart => {
    const { x, z } = cellCenter(n * 2 + 1);
    const size = [R.cell - 0.05, 0.05, R.cell - 0.05];
    return ['box', size, '#b4dcf5', [x, 0.01, z], { finish: 'glanz' }];
  }),
  ...Array.from({ length: 9 }, (_, n): PropPart => {
    const height = 2.6 + ((n * 7) % 5) * 0.35;
    const at = [(n - 4) * 2, height / 2 - 0.3, CAVE.halfZ + 2.9 + (n % 2) * 0.5];
    return ['cyl', [1.2, 2.7, height], n % 2 ? ROCK : '#5a6d9c', at, MATT];
  }),
  ...[-1, 1].flatMap((side): PropPart[] =>
    [-2.6, 0.4, 3.2].map((z, n): PropPart => {
      const at = [side * (CAVE.halfX + 2 + (n % 2) * 0.3), 0.8 - n * 0.1 + n * 0.3, z];
      return ['cyl', [0.9, 2.4, 2 + n * 0.5], n % 2 ? '#5a6d9c' : ROCK, at, MATT];
    }),
  ),
  ...Array.from({ length: 7 }, (_, n): PropPart => {
    const at = [(n - 3) * 2.2 + 0.4, 0.05, CAVE.halfZ + 0.95];
    return ['ball', [1.4, 0.6 + (n % 3) * 0.2, 0.9], '#ffffff', at, { finish: 'matt', detail: 12 }];
  }),
];
/** Zapfen: Spitze unten steckt im Boden, oben breit. */
const ICICLE: readonly PropPart[] = [
  ['cyl', [0.95, 0.14, 1.5], ICE, [0, 0.8, 0], { finish: 'glanz', detail: 8, emissive: 0.1 }],
  ['cyl', [0.5, 0.95, 0.24], '#ffffff', [0, 1.66, 0], { finish: 'matt', detail: 8 }],
  ['cyl', [0.12, 0.5, 0.6], ICE, [0.42, 0.36, -0.2], { detail: 6, rot: [0.2, 0, -0.5] }],
  ['cyl', [0.12, 0.44, 0.5], ICE, [-0.4, 0.32, 0.15], { detail: 6, rot: [-0.2, 0, 0.6] }],
  ['ball', [1.4, 0.5, 1.4], '#ffffff', [0, 0.12, 0], { finish: 'matt', detail: 10 }],
];
/** Schatten für ein Feld (Radius 1, wächst), roter Rahmen in Feldgröße. */
const SHADOW: readonly PropPart[] = [
  ['disc', [R.cell], '#16264a', [0, 0.05, 0], { alpha: 0.6, detail: 28 }],
];
const FRAME: readonly PropPart[] = [-1, 1].flatMap((side): PropPart[] => {
  const off = side * (R.cell / 2 - 0.08);
  const look = { emissive: 0.7 } as const;
  return [
    ['box', [R.cell - 0.05, 0.04, 0.09], '#ff3b4e', [0, 0.06, off], look],
    ['box', [0.09, 0.04, R.cell - 0.05], '#ff3b4e', [off, 0.06, 0], look],
  ];
});
const CRYSTAL: readonly PropPart[] = [
  ['cyl', [0, 0.5, 0.5], '#ff7ad9', [0, 0.85, 0], { emissive: 0.6, detail: 6, finish: 'glanz' }],
  ['cyl', [0.5, 0, 0.5], '#d94fc0', [0, 0.35, 0], { emissive: 0.6, detail: 6, finish: 'glanz' }],
  ['ring', [0.95, 0.06], '#ffffff', [0, 0.06, 0], { emissive: 0.6, detail: 24 }],
];
type Pools = Record<'shadow' | 'frame' | 'icicle' | 'crystal', NodePool<TransformNode>>;

class EiszapfenTauwetter extends KitMinigame<HoehleLogic, HoehleEvent> {
  private pools: Pools | null = null;

  constructor() {
    super(INFO, 'eishoehle', HoehleLogic, HoehleBot);
  }

  protected async build(stage: MinigameStage, _logic: HoehleLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', ARENA, { zoom: 0.76 });
    await buildArena(stage, ARENA, { ort: 'bad' });
    buildParts(stage, stage.node('hoehle'), CAVERN, 'hoehle', 0);
    await stage.pace();
    this.pools = {
      shadow: await propPool(stage, 'zapfenschatten', SHADOW, 4),
      frame: await propPool(stage, 'zapfenfeld', FRAME, 4),
      icicle: await propPool(stage, 'eiszapfen', ICICLE, 24),
      crystal: await propPool(stage, 'kristall', CRYSTAL, R.maxCrystals),
    };
    for (const player of ctx.players) {
      this.figures.set(player.slot, await SlotFigure.create(stage, player, { ringRadius: 0.45 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: HoehleLogic): null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    return null;
  }

  protected override status(slot: Slot, logic: HoehleLogic) {
    const who = logic.caver(slot);
    return !who || who.hearts <= 0 ? 'raus' : heartsText(who);
  }

  protected override banner(logic: HoehleLogic) {
    return logic.clock.finale ? 'Es taut überall!' : undefined;
  }

  protected onEvent(event: HoehleEvent, fx: Sdk.MinigameFx): void {
    switch (event.type) {
      case 'finale': {
        fx.sound('buzz');
        return;
      }
      case 'warn': {
        fx.sound('tick', { volume: 0.35, pitch: 1.5 });
        return;
      }
      case 'crystal':
        return;
      case 'melt':
      case 'impact': {
        const { x, z } = cellCenter(event.index);
        const melt = event.type === 'melt';
        fx.sound(melt ? 'splash' : 'bump', { volume: 0.5, pitch: melt ? 1.3 : 1.2 });
        fx.burst(melt ? 'splash' : 'impact', { x, y: 0.4, z }, ICE);
        return;
      }
      case 'collect': {
        fx.sound('coin', { pitch: 1.2 });
        fx.burst('sparkle', { x: event.who.x, y: 1, z: event.who.z }, '#ff7ad9');
        return;
      }
      case 'hit': {
        fx.sound(event.who.hearts > 0 ? 'hit' : 'lose');
        fx.burst('stars', { x: event.who.x, y: 1.2, z: event.who.z });
        fx.shake(0.25);
      }
    }
  }

  protected sync(dt: number, logic: HoehleLogic): void {
    const now = logic.clock.time;
    const { pools } = this;
    if (pools) for (const pool of Object.values(pools)) pool.releaseAll();
    for (const hazard of logic.falling.hazards) {
      if (hazard.phase !== 'warn') continue;
      const index = logic.cellOf(hazard);
      const { x, z } = cellCenter(index);
      const p = (now - hazard.warnAt) / (hazard.activeAt - hazard.warnAt);
      const shadow = pools?.shadow.acquire(index);
      shadow?.position.set(x, 0, z);
      shadow?.scaling.setAll(0.25 + 0.75 * p);
      pools?.frame.acquire(index).position.set(x, 0, z);
      // Der Zapfen fällt erst im letzten Viertel, dann schnell.
      const fall = Math.max(0, (p - 0.75) / 0.25);
      if (fall > 0) {
        pools?.icicle.acquire(index).position.set(x, DROP_FROM * (1 - fall * fall), z);
      }
    }
    for (const { index } of logic.blocks) {
      const { x, z } = cellCenter(index);
      const node = pools?.icicle.acquire(index);
      node?.position.set(x, -0.15, z);
      if (node) node.rotation.y = index * 1.7;
    }
    for (const { index, bornAt } of logic.crystals) {
      const { x, z } = cellCenter(index);
      const node = pools?.crystal.acquire(index);
      node?.position.set(x, 0.1 + Math.sin(now * 3 + index) * 0.06, z);
      node?.scaling.setAll(Math.min(1, (now - bornAt) / 0.25 + 0.05));
      if (node) node.rotation.y = now * 2;
    }
    for (const who of logic.cavers) this.syncCaver(who, now, dt);
  }

  private syncCaver(who: Caver, now: number, dt: number): void {
    const figure = this.figures.get(who.slot);
    if (who.hearts <= 0) {
      // Raus: friert hinten an der Höhlenwand.
      figure?.place((who.slot - 2.5) * 2.2, CAVE.halfZ + 1.3, Math.PI);
      figure?.show({ stunned: false, moving: false }, dt, true);
      if (!this.over) figure?.anim.play('sad');
      return;
    }
    figure?.place(who.x, who.z, who.heading);
    figure?.show(walkerFigureState(who, now), dt, this.over);
  }
}

export const eiszapfenTauwetter: Sdk.MinigameModule = {
  info: INFO,
  create: () => new EiszapfenTauwetter(),
};
