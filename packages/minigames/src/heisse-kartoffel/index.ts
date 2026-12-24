/**
 * Heiße Kartoffel (MG-050) – Ansicht: Lagerfeuer im Wald, die Figuren im Kreis. Zwei Kartoffeln
 * wandern reihum. Glühen sie, leuchtet eine Hülle um sie; je Hitzestufe tanzt eine Flamme darüber.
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
  NodePool,
  type PropPart,
  SLOT_COLOR,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { KartoffelBot } from './bot.ts';
import { HEISSE_KARTOFFEL_INFO as INFO } from './info.ts';
import { KARTOFFEL_RULES as R, KartoffelLogic, type KartoffelEvent, type Potato } from './logic.ts';

const CLEARING = arenaLayout({ form: 'rund', radius: 5.2 });
const REACH = 3.4;
const EMBER = '#ff5a1f';
const MATT = { finish: 'matt', detail: 14 } as const;
const LACK = { finish: 'lack', detail: 14 } as const;

const FIRE: readonly PropPart[] = [
  ...Array.from({ length: 9 }, (_, n): PropPart => {
    const a = (n / 9) * Math.PI * 2;
    return [
      'ball',
      [0.55, 0.4, 0.5],
      '#8f97a3',
      [Math.cos(a) * 1.15, 0.18, Math.sin(a) * 1.15],
      MATT,
    ];
  }),
  ...[0.4, 1.45, 2.5].map((turn): PropPart => {
    return ['cyl', [0.24, 0.24, 1.6], '#6b4428', [0, 0.25, 0], { ...MATT, rot: [1.57, turn, 0] }];
  }),
];
const BLAZE: readonly PropPart[] = [
  ['cyl', [0.02, 0.95, 1.5], '#ff8a1f', [0, 0.95, 0], { ...LACK, emissive: 0.8 }],
  ['cyl', [0.02, 0.6, 1], '#ffd43b', [0.1, 0.8, -0.25], { ...LACK, emissive: 0.9 }],
];
const LOG: readonly PropPart[] = [
  ['cyl', [1.15, 1.2, 0.36], '#8a5a3c', [0, 0.18, 0], MATT],
  ['cyl', [0.95, 0.95, 0.05], '#e8c79a', [0, 0.38, 0], MATT],
  ['ring', [1.16, 0.1], SLOT_COLOR, [0, 0.34, 0], { ...LACK, detail: 24 }],
];
const SPUD: readonly PropPart[] = [
  ['ball', [0.95, 0.7, 0.68], '#a8713a', [0, 0, 0], MATT],
  ['ball', [0.12], '#7a5228', [0.24, 0.16, -0.26], MATT],
  ['ball', [0.1], '#7a5228', [-0.2, -0.06, -0.31], MATT],
  ['ball', [0.1], '#7a5228', [-0.05, 0.24, -0.22], MATT],
];
const AURA: readonly PropPart[] = [
  ['ball', [1.32, 1.05, 1.05], EMBER, [], { alpha: 0.5, emissive: 1, detail: 16 }],
  ['ring', [1.6, 0.1], '#ffd43b', [], { emissive: 1, detail: 24 }],
];
const FLAME: readonly PropPart[] = [
  ['cyl', [0.01, 0.24, 0.5], '#ffd43b', [0, 0.2, 0], { ...LACK, detail: 8, emissive: 0.8 }],
];

interface Spud {
  readonly root: TransformNode;
  readonly aura: TransformNode;
  readonly flames: readonly TransformNode[];
  setEnabled(on: boolean): void;
}

class HeisseKartoffel extends KitMinigame<KartoffelLogic, KartoffelEvent> {
  private spuds: NodePool<Spud> | null = null;
  private blaze: TransformNode | null = null;

  constructor() {
    super(INFO, 'kartoffel', KartoffelLogic, KartoffelBot);
  }

  protected async build(stage: MinigameStage, logic: KartoffelLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', CLEARING, {
      position: { x: 0, y: 8.6, z: -11.4 },
      target: { x: 0, y: 0.9, z: -0.1 },
    });
    await buildArena(stage, CLEARING, { ort: 'wald', kulisse: true });
    buildParts(stage, stage.node('feuerstelle'), FIRE, 'feuerstelle', 0);
    this.blaze = buildProp(stage, 'lagerfeuer', BLAZE, 0);
    this.spuds = new NodePool(() => createSpud(stage));
    await this.spuds.warm(stage, R.potatoes);
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      const { x, z } = this.seat(slot, logic);
      buildProp(stage, 'baumstumpf', LOG, slot, { x, z, slotColor });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  /** Plätze im Uhrzeigersinn rund ums Feuer, links oben beginnend. */
  private seat(slot: Slot, logic: KartoffelLogic): { x: number; z: number } {
    const share = logic.slots.indexOf(slot) / logic.slots.length;
    const angle = (logic.slots.length === 2 ? Math.PI : Math.PI * 0.75) - share * Math.PI * 2;
    return { x: Math.cos(angle) * REACH * 1.15, z: Math.sin(angle) * REACH * 0.85 };
  }

  /** Stelle vor dem Bauch der Figur, etwas zur Kamera, damit nichts verdeckt ist. */
  private hand(slot: Slot, logic: KartoffelLogic) {
    const { x, z } = this.seat(slot, logic);
    return { x: x * 0.86, y: 1.3, z: z * 0.86 - 0.55 };
  }

  protected input(slot: Slot, input: MinigameInput, logic: KartoffelLogic) {
    return input.type === 'press' && input.button === 'a' ? logic.pass(slot) : null;
  }

  protected override status(slot: Slot, logic: KartoffelLogic) {
    const cook = logic.cook(slot);
    if (!cook) return undefined;
    if (logic.clock.time < cook.sootUntil) return 'verrußt';
    if (logic.clock.time < cook.burnUntil) return 'autsch!';
    const potato = logic.held(slot)[0];
    return potato ? `heiß: +${String(R.worth[logic.level(potato) - 1] ?? 1)}` : undefined;
  }

  protected onEvent(event: KartoffelEvent, fx: Sdk.MinigameFx, logic: KartoffelLogic): void {
    const at = this.hand(event.slot, logic);
    switch (event.type) {
      case 'serve': {
        fx.sound('pop', { volume: 0.5 });
        fx.burst('sparkle', at);
        return;
      }
      case 'glow': {
        fx.sound('tick', { volume: 0.25, pitch: 1.3 });
        return;
      }
      case 'pass': {
        const level = event.level ?? 1;
        fx.sound('whoosh', { volume: 0.4, pitch: 0.8 + level * 0.1 });
        if (level >= R.maxLevel - 1) {
          fx.sound('coin');
          fx.burst('stars', at);
        }
        return;
      }
      case 'ouch': {
        fx.sound('hit', { volume: 0.4 });
        fx.burst('smoke', at);
        return;
      }
      case 'burst': {
        fx.sound('bump');
        fx.burst('impact', at, EMBER);
        fx.burst('smoke', at, '#2b2426');
        fx.shake(0.3);
      }
    }
  }

  protected sync(dt: number, logic: KartoffelLogic): void {
    const now = logic.clock.time;
    const live = new Set<number>();
    for (const potato of this.over ? [] : logic.potatoes) {
      live.add(potato.id);
      const spud = this.spuds?.acquire(potato.id);
      if (spud) this.syncSpud(spud, potato, logic);
    }
    this.spuds?.retain(live);
    const flicker = Math.sin(now * 17) * 0.08;
    this.blaze?.scaling.set(1 - flicker, 1 + flicker * 1.6, 1 - flicker);
    for (const cook of logic.cooks) {
      const { x, z } = this.seat(cook.slot, logic);
      const busy = logic.held(cook.slot).length > 0;
      // Mit Kartoffel in der Hand tritt man von einem Bein aufs andere.
      const hop = busy ? Math.abs(Math.sin(now * 11)) * 0.12 : 0;
      const figure = this.figures.get(cook.slot);
      figure?.place(x, z, Math.atan2(-x, -z - 3), 0.38 + hop);
      const stunned = now < Math.max(cook.burnUntil, cook.sootUntil);
      figure?.show({ stunned, dashing: busy, moving: false }, dt, this.over);
    }
  }

  private syncSpud(spud: Spud, potato: Potato, logic: KartoffelLogic): void {
    const now = logic.clock.time;
    const to = this.hand(potato.holder, logic);
    const from = potato.flight ? this.hand(potato.flight.from, logic) : to;
    const share = potato.flight ? 1 - (potato.flight.until - now) / R.flightS : 1;
    // Zwei Kartoffeln in einer Hand liegen übereinander.
    const stack = potato.flight ? 0 : logic.held(potato.holder).indexOf(potato) * 0.85;
    const arc = Math.sin(share * Math.PI) * 1.5;
    const level = logic.level(potato);
    const shiver = level >= R.maxLevel - 1 ? Math.sin(now * 50) * 0.05 : 0;
    spud.root.position.set(
      from.x + (to.x - from.x) * share + shiver,
      from.y + (to.y - from.y) * share + arc + stack,
      from.z + (to.z - from.z) * share,
    );
    spud.root.rotation.z = potato.flight ? share * Math.PI * 2 : 0;
    spud.aura.setEnabled(potato.glowing);
    spud.aura.scaling.setAll(1 + Math.sin(now * 24) * 0.05);
    for (const [n, flame] of spud.flames.entries()) {
      flame.setEnabled(n < level && !potato.flight);
      flame.position.x = (n - (level - 1) / 2) * 0.3;
      flame.scaling.y = 1 + Math.sin(now * 20 + n * 2) * 0.2;
    }
  }
}

function createSpud(stage: MinigameStage): Spud {
  const key = stage.count;
  const root = buildProp(stage, 'kartoffel', SPUD, key);
  const aura = buildProp(stage, 'glut', AURA, key, { parent: root, hidden: true });
  const flames = Array.from({ length: R.maxLevel }, (_, n) => {
    const at = { parent: root, y: 0.35, hidden: true };
    return buildProp(stage, 'hitzestufe', FLAME, `${String(key)}-${String(n)}`, at);
  });
  return {
    root,
    aura,
    flames,
    setEnabled: (on) => {
      root.setEnabled(on);
    },
  };
}

export const heisseKartoffel: Sdk.MinigameModule = {
  info: INFO,
  create: () => new HeisseKartoffel(),
};
