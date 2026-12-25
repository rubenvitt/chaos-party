/**
 * Kuchen-Schnapper (MG-214) – Ansicht: Kaffeetafel von schräg oben, in der Mitte die Torte (je Stockwerk ein
 * Stück für jeden). Beim Teilen liegt vor jedem ein Stück, ein Schnapper springt mitten hinein, und
 * bei zweien klatscht alles auf den Tisch. Sahne im Gesicht bleibt kleben.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  propPool,
  SLOT_COLOR,
  VoteMinigame,
  type MinigameStage,
  type NodePool,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { SchnapperBot } from './bot.ts';
import { KUCHEN_SCHNAPPER_INFO as INFO } from './info.ts';
import { SCHNAPPER_RULES, SchnapperLogic, type SchnapperEvent } from './logic.ts';

const PARTY = arenaLayout({ form: 'rund', radius: 5 });
const LACK = { finish: 'lack', detail: 28 } as const;
const MATT = { finish: 'matt', detail: 28 } as const;
const TABLE_Y = 0.7;
const TABLE: readonly PropPart[] = [
  ['cyl', [5.2, 5.2, 0.16], '#dbeeff', [0, TABLE_Y - 0.08, 0], MATT],
  ['cyl', [5.3, 5.6, 0.4], '#74b9ff', [0, TABLE_Y - 0.34, 0], MATT],
  ['cyl', [0.8, 1.6, 0.6], '#c98b4f', [0, 0.2, 0], MATT],
];
const LAYERS: readonly (readonly PropPart[])[] = ['#ff9fc4', '#8fd6ff', '#b2f2bb', '#ffd43b'].map(
  (color, n): PropPart[] => {
    const wide = 2.5 - n * 0.5;
    return [
      ['cyl', [wide, wide, 0.4], color, [0, 0.2, 0], LACK],
      ['cyl', [wide + 0.06, wide + 0.06, 0.1], '#ffffff', [0, 0.42, 0], LACK],
    ];
  },
);
const CHERRY: readonly PropPart[] = [['ball', [0.36], '#e0233d', [0, 0.15, 0], LACK]];
const PLATE: readonly PropPart[] = [
  ['cyl', [0.95, 0.75, 0.08], '#ffffff', [0, 0.05, 0], LACK],
  ['ring', [0.86, 0.07], SLOT_COLOR, [0, 0.1, 0], LACK],
];
const SLICE: readonly PropPart[] = [
  ['cyl', [0.62, 0.62, 0.32], '#ff9fc4', [0, 0.16, 0], { ...LACK, detail: 3 }],
  ['ball', [0.2], '#e0233d', [0, 0.38, 0], LACK],
];
const CREAM: readonly PropPart[] = [
  ['ball', [0.5, 0.34, 0.3], '#ffffff', [0, 0, 0], LACK],
  ['ball', [0.3, 0.26, 0.24], '#ffffff', [-0.28, 0.1, 0.06], LACK],
  ['ball', [0.3, 0.26, 0.24], '#ffffff', [0.26, -0.06, 0.06], LACK],
  ['ball', [0.24, 0.22, 0.2], '#ffffff', [0.08, 0.28, 0.02], LACK],
];
const SPLAT: readonly PropPart[] = [
  ['ball', [3.4, 0.16, 2.6], '#ffffff', [0, 0.05, 0], LACK],
  ['ball', [1.6, 0.22, 1.4], '#ff9fc4', [-0.5, 0.1, 0.2], LACK],
  ['ball', [1.2, 0.22, 1], '#8fd6ff', [0.7, 0.1, -0.3], LACK],
];

class KuchenSchnapper extends VoteMinigame<'waehlen' | 'zeigen', SchnapperEvent, SchnapperLogic> {
  private readonly layers: TransformNode[] = [];
  private readonly creams = new Map<Slot, TransformNode>();
  private cherry: TransformNode | null = null;
  private splat: TransformNode | null = null;
  private slices: NodePool<TransformNode> | null = null;

  constructor() {
    super(INFO, 'schnapper', SchnapperLogic, SchnapperBot);
  }

  protected async build(stage: MinigameStage, _logic: SchnapperLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', PARTY, { zoom: 0.82, targetY: 1.5 });
    await buildArena(stage, PARTY, { ort: 'kueche', kulisse: true });
    buildProp(stage, 'kaffeetafel', TABLE, 0);
    for (const [n, parts] of LAYERS.entries()) {
      this.layers.push(buildProp(stage, 'torte', parts, n, { y: TABLE_Y }));
    }
    this.cherry = buildProp(stage, 'kirsche', CHERRY, 0);
    this.splat = buildProp(stage, 'tortenklecks', SPLAT, 0, { y: TABLE_Y, hidden: true });
    await this.seat(stage, ctx, (index, count) => {
      const angle = Math.PI * (1.5 + (2 * (index + (count === 4 ? 0.5 : 0))) / count);
      return { x: Math.cos(angle) * 3.7, z: Math.sin(angle) * 3.3 };
    });
    this.slices = await propPool(stage, 'tortenstueck', SLICE, ctx.players.length * 4);
    for (const { slot, color: slotColor } of ctx.players) {
      const home = this.homes.get(slot) ?? { x: 0, z: 0 };
      buildProp(stage, 'teller', PLATE, slot, {
        x: home.x * 0.56,
        y: TABLE_Y,
        z: home.z * 0.56,
        slotColor,
      });
      this.creams.set(slot, buildProp(stage, 'sahne', CREAM, slot, { hidden: true }));
    }
    this.buildTimer(stage, 4, { y: 0.5, z: -4.9 });
  }

  protected override banner(logic: SchnapperLogic) {
    if (logic.phase === 'waehlen') return `Torte mit ${String(logic.pieces)} Stücken`;
    if (logic.result === 'gefallen') return 'Platsch! Alle wollten alles.';
    return logic.result === 'geteilt' ? 'Alle teilen. Wie nett!' : undefined;
  }

  protected show(
    event: SchnapperEvent | { type: 'phase' },
    fx: Sdk.MinigameFx,
    logic: SchnapperLogic,
  ) {
    const cake = { x: 0, y: 1.6, z: 0 };
    if (event.type === 'cake') {
      fx.sound('pop', { pitch: 1.2 - event.pieces / 40 });
      for (const slot of logic.slots) this.send(slot, logic);
    } else if (event.type === 'result') {
      if (event.result === 'geteilt') fx.sound('coin');
      if (event.result === 'geschnappt' && event.slot !== null) {
        fx.sound('whoosh');
        fx.burst('stars', cake);
        this.send(event.slot, logic, { x: 0, y: TABLE_Y + 0.3, z: 0 });
      }
      if (event.result === 'gefallen') {
        fx.sound('splash');
        fx.burst('splash', cake, '#ffffff');
        fx.shake(0.15);
        for (const [slot, pick] of logic.shown) {
          const home = this.homes.get(slot) ?? { x: 0, z: 0 };
          if (pick === 'schnappen')
            this.send(slot, logic, { x: home.x * 0.45, y: TABLE_Y, z: home.z * 0.45 });
        }
      }
    }
  }

  protected sync(dt: number, logic: SchnapperLogic): void {
    const showing = logic.phase === 'zeigen';
    const whole = !showing || logic.result === 'liegen';
    const floors = Math.min(
      SCHNAPPER_RULES.finalSize,
      Math.round(logic.pieces / logic.slots.length),
    );
    for (const [n, layer] of this.layers.entries()) {
      layer.setEnabled(whole && n < floors);
      layer.position.y = TABLE_Y + n * 0.46;
    }
    this.cherry?.setEnabled(whole && floors > 0);
    this.cherry?.position.set(0, TABLE_Y + floors * 0.46, 0);
    this.splat?.setEnabled(showing && logic.result === 'gefallen');
    this.slices?.recycle();
    for (const slot of logic.slots) {
      const home = this.homes.get(slot) ?? { x: 0, z: 0 };
      const got = showing ? Math.min(4, Math.max(0, logic.gains.get(slot) ?? 0)) : 0;
      for (let n = 0; n < got; n++) {
        const at = { x: home.x * 0.56 + ((n % 2) - 0.5) * 0.3, z: home.z * 0.56 };
        this.slices
          ?.acquire(slot * 10 + n)
          .position.set(at.x, TABLE_Y + 0.1 + Math.floor(n / 2) * 0.34, at.z);
      }
      const { x, y, z } = this.spotOf(slot, logic);
      const failed =
        showing && logic.result === 'gefallen' && logic.shown.get(slot) === 'schnappen';
      this.stand(slot, logic, dt, { stunned: failed });
      const cream = this.creams.get(slot);
      const thick = logic.cream(slot);
      cream?.setEnabled(thick > 0);
      cream?.position.set(x, y + 1.35, z - 0.42);
      cream?.scaling.setAll(0.75 + thick * 0.3);
    }
    this.slices?.sweep();
    this.syncTimer(logic);
  }
}

export const kuchenSchnapper: Sdk.MinigameModule = {
  info: INFO,
  create: () => new KuchenSchnapper(),
};
