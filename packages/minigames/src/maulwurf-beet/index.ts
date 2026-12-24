/**
 * Maulwurf-Beet (MG-041) – Ansicht: von oben auf vier Beete mit je fünf Löchern. Ein Hammer in
 * Spielerfarbe schwebt über dem gewählten Loch, die Radieschenreihe am Rand zeigt den Vorrat.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, type Zone } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildParts,
  buildProp,
  createCamera,
  KitMinigame,
  type MinigameStage,
  type NodePool,
  type PropPart,
  propPool,
  SLOT_COLOR,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { BeetBot } from './bot.ts';
import { MAULWURF_BEET_INFO as INFO } from './info.ts';
import {
  BEET_RULES as R,
  BeetLogic,
  HOLES,
  type Bed,
  type BeetEvent,
  type Mole,
  type MoleKind,
} from './logic.ts';

const GARDEN = arenaLayout({ form: 'eigenbereiche', zoneHalf: 2.6, gap: 0.5 });
/** Abstand der Löcher und wie weit das Lochkreuz im Beet zur Außenseite Platz lässt. */
const GAP = 1.5;
const SHIFT = 0.55;
const SOIL = '#7a4e2e';
const GOLD = '#ffc21f';
const MATT = { finish: 'matt', detail: 12 } as const;
const LACK = { finish: 'lack', detail: 12 } as const;

const holeParts: readonly PropPart[] = HOLES.flatMap(([x, z]): PropPart[] => [
  ['cyl', [1.02, 1.34, 0.2], SOIL, [x * GAP, 0.1, z * GAP], { finish: 'matt', detail: 18 }],
  ['disc', [0.86], '#2a1a10', [x * GAP, 0.21, z * GAP], { detail: 18 }],
]);
const mole = (fur: string, extra: readonly PropPart[] = []): readonly PropPart[] => [
  ['ball', [0.78, 1, 0.78], fur, [0, 0.2, 0], MATT],
  ['ball', [0.24], '#ff7fa0', [0, 0.42, -0.38], LACK],
  ['ball', [0.13], '#1d1410', [-0.17, 0.56, -0.28], LACK],
  ['ball', [0.13], '#1d1410', [0.17, 0.56, -0.28], LACK],
  ...extra,
];
const MOLES: Record<MoleKind, readonly PropPart[]> = {
  normal: mole('#5b4a5e'),
  helm: mole('#5b4a5e', [
    ['ball', [0.9, 0.62, 0.9], '#9aa7b5', [0, 0.62, 0.05], { finish: 'metall', detail: 14 }],
    ['ring', [0.92, 0.1], '#5f6b78', [0, 0.56, 0.05], { finish: 'metall', detail: 16 }],
  ]),
  gold: mole(GOLD, [
    ['cyl', [0.62, 0.46, 0.26], '#ffe98a', [0, 0.78, 0], { finish: 'metall', detail: 6 }],
  ]),
};
const HAMMER: readonly PropPart[] = [
  ['cyl', [0.7, 0.7, 0.9], SLOT_COLOR, [0, 0, 0], { ...LACK, rot: [Math.PI / 2, 0, 0] }],
  ['cyl', [0.12, 0.12, 1.3], '#c98b4f', [0.75, 0, 0], { ...MATT, rot: [0, 0, Math.PI / 2] }],
];
const AIM: readonly PropPart[] = [
  ['ring', [1.36, 0.12], SLOT_COLOR, [], { detail: 24, emissive: 0.5 }],
];
const RADISH: readonly PropPart[] = [
  ['ball', [0.44], '#e0336b', [0, 0.2, 0], LACK],
  ['cyl', [0.3, 0.05, 0.3], '#58b947', [0, 0.5, 0], { ...MATT, detail: 6 }],
];
/** So viele Radieschen stehen für den vollen Vorrat. */
const ROW = 5;

class MaulwurfBeet extends KitMinigame<BeetLogic, BeetEvent> {
  private pools: Record<MoleKind, NodePool<TransformNode>> | null = null;
  private readonly tools = new Map<Slot, { hammer: TransformNode; aim: TransformNode }>();
  private readonly rows = new Map<Slot, TransformNode[]>();

  constructor() {
    super(INFO, 'beet', BeetLogic, BeetBot);
  }

  protected async build(stage: MinigameStage, _logic: BeetLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'draufsicht', GARDEN, { zoom: 0.96 });
    await buildArena(stage, GARDEN, { ort: 'garten', players: ctx.players, kulisse: true });
    const count = ctx.players.length;
    this.pools = {
      normal: await propPool(stage, 'maulwurf', MOLES.normal, count * 3),
      helm: await propPool(stage, 'helm-maulwurf', MOLES.helm, count),
      gold: await propPool(stage, 'gold-maulwurf', MOLES.gold, 2),
    };
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const zone = GARDEN.zones[index];
      if (!zone) continue;
      const side = Math.sign(zone.x);
      const holes = stage.node('loecher');
      holes.position.set(zone.x - side * SHIFT, 0.04, zone.z);
      buildParts(stage, holes, holeParts, 'loch', slot);
      await stage.pace();
      this.tools.set(slot, {
        hammer: buildProp(stage, 'hammer', HAMMER, slot, { slotColor }),
        aim: buildProp(stage, 'zielring', AIM, slot, { slotColor }),
      });
      this.rows.set(
        slot,
        Array.from({ length: ROW }, (_, n) => {
          const at = { x: zone.x + side * 1.7, y: 0.06, z: zone.z + 0.2 + (n - 2) * 0.46 };
          return buildProp(stage, 'radieschen', RADISH, `${String(slot)}-${String(n)}`, at);
        }),
      );
      const figure = await SlotFigure.create(stage, player);
      this.figures.set(slot, figure);
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: BeetLogic): BeetEvent | null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.whack(slot) : null;
  }

  protected override status(slot: Slot, logic: BeetLogic) {
    const gold = logic.bed(slot)?.moles.some((entry) => entry.kind === 'gold');
    return gold ? 'Gold!' : undefined;
  }

  protected onEvent(event: BeetEvent, fx: Sdk.MinigameFx, logic: BeetLogic): void {
    const at = { ...this.holeAt(event.slot, event.hole, logic), y: 0.7 };
    switch (event.type) {
      case 'up': {
        fx.sound('pop', { volume: 0.12, pitch: 0.7 });
        return;
      }
      case 'steal': {
        fx.sound('fall', { volume: 0.4 });
        fx.burst('smoke', at, SOIL);
        return;
      }
      case 'whack': {
        fx.sound('hit', { volume: 0.5 });
        fx.burst('stars', at);
        return;
      }
      case 'clonk': {
        fx.sound('tick', { pitch: 0.6 });
        fx.burst('impact', at);
        return;
      }
      case 'flee': {
        fx.sound('whoosh');
        fx.burst('sparkle', at, GOLD);
        return;
      }
      case 'prize': {
        fx.sound('coin');
        fx.burst('confetti', at, GOLD);
        fx.shake(0.15);
        return;
      }
      case 'miss': {
        fx.sound('bump', { volume: 0.3 });
        fx.burst('dust', at, SOIL);
      }
    }
  }

  private zoneOf(slot: Slot, logic: BeetLogic): Zone | undefined {
    return GARDEN.zones[logic.slots.indexOf(slot)];
  }

  private holeAt(slot: Slot, hole: number, logic: BeetLogic): { x: number; z: number } {
    const zone = this.zoneOf(slot, logic);
    const [x, z] = HOLES[hole] ?? HOLES[0];
    const middle = (zone?.x ?? 0) - Math.sign(zone?.x ?? 0) * SHIFT;
    return { x: middle + x * GAP, z: (zone?.z ?? 0) + z * GAP };
  }

  protected sync(dt: number, logic: BeetLogic): void {
    const now = logic.clock.time;
    const live = { normal: new Set<number>(), helm: new Set<number>(), gold: new Set<number>() };
    for (const bed of logic.beds) {
      for (const entry of bed.moles) {
        // Der erste Schlag haut den Helm herunter.
        const look = entry.kind === 'helm' && entry.hits > 0 ? 'normal' : entry.kind;
        live[look].add(entry.id);
        const node = this.pools?.[look].acquire(entry.id);
        if (node) this.syncMole(node, bed, entry, now, logic);
      }
      this.syncBed(bed, now, dt, logic);
    }
    for (const kind of ['normal', 'helm', 'gold'] as const) this.pools?.[kind].retain(live[kind]);
  }

  private syncMole(node: TransformNode, bed: Bed, entry: Mole, now: number, logic: BeetLogic) {
    const { x, z } = this.holeAt(bed.slot, entry.hole, logic);
    const up = Math.min(1, (now - entry.bornAt) / 0.18);
    // Kurz bevor er zugreift, zappelt er.
    const hurry = entry.stealAt - now < 0.55 ? Math.sin(now * 45) * 0.12 : 0;
    node.position.set(x + hurry, -0.75 + up * 0.95, z);
    node.rotation.y = hurry * 2;
  }

  private syncBed(bed: Bed, now: number, dt: number, logic: BeetLogic): void {
    const at = this.holeAt(bed.slot, bed.aim, logic);
    const tools = this.tools.get(bed.slot);
    const swing = bed.swingAt < 0 ? 0 : Math.max(0, 1 - (now - bed.swingAt) / 0.22);
    tools?.aim.position.set(at.x, 0.3, at.z);
    tools?.hammer.position.set(at.x + 0.35, 1.9 - swing * 1.1, at.z);
    if (tools) tools.hammer.rotation.z = -0.5 + swing * 0.5;
    const stock = Math.ceil((logic.board.get(bed.slot) / R.radishes) * ROW);
    for (const [n, node] of (this.rows.get(bed.slot) ?? []).entries()) node.setEnabled(n < stock);
    const zone = this.zoneOf(bed.slot, logic);
    const figure = this.figures.get(bed.slot);
    if (!zone) return;
    const side = Math.sign(zone.x);
    figure?.place(zone.x + side * 3.5, zone.z - 0.4, -side * 1.9);
    const broke = logic.board.get(bed.slot) === 0;
    figure?.show({ stunned: broke, dashing: swing > 0, moving: false }, dt, this.over);
  }
}

export const maulwurfBeet: Sdk.MinigameModule = {
  info: INFO,
  create: () => new MaulwurfBeet(),
};
