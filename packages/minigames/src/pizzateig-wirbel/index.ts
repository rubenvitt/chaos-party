/**
 * Pizzateig-Wirbel (MG-222) – Ansicht: Theke von der Seite. Der Teig fliegt schräg zur Kamera
 * gekippt, um ihn herum zwei Ringe: Zwischen dem grünen und dem roten muss sein Rand liegen, wenn
 * man ihn fängt. Logik in `logic.ts`.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  SLOT_COLOR,
  SlotFigure,
  buildArena,
  buildProp,
  createCamera,
  type MinigameStage,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { TeigBot } from './bot.ts';
import { PIZZATEIG_WIRBEL_INFO as INFO } from './info.ts';
import { TEIG_RULES as R, TeigLogic, type TeigEvent, type Tosser } from './logic.ts';

const LANE = 3.5;
const BAR = arenaLayout({ form: 'eckig', halfX: 7, halfZ: 2.2 });
/** Höhe der Hände und Neigung des Teigs zur Kamera. */
const HANDS_Y = 2.35;
const TILT = -1.05;
/** Durchmesser im Bild je Größe in den Regeln. */
const WIDE = 1.62;
const LACK = { finish: 'lack', detail: 16 } as const;
const MATT = { finish: 'matt', detail: 14 } as const;

/** Einheitsteig (Durchmesser 1), wird auf Größe gezogen. Mehlpunkte zeigen die Drehung. */
const DOUGH: readonly PropPart[] = [
  ['cyl', [1, 0.94, 0.14], '#f3d9a4', [0, 0, 0], { ...MATT, detail: 28 }],
  ['cyl', [0.8, 0.8, 0.02], '#ffefc9', [0, 0.075, 0], { ...MATT, detail: 24 }],
  ...[0, 1, 2].map((n): PropPart => {
    const a = (n / 3) * Math.PI * 2;
    const at = [Math.cos(a) * 0.27, 0.09, Math.sin(a) * 0.27];
    return ['cyl', [0.15, 0.15, 0.02], '#d9a95c', at, MATT];
  }),
];
const ring = (color: string): readonly PropPart[] => [
  ['ring', [1, 0.045], color, [0, 0, 0], { ...LACK, detail: 40, emissive: 0.6 }],
];
const INNER = ring('#2fb344');
const OUTER = ring('#e03131');
const COUNTER: readonly PropPart[] = [
  ['box', [3.1, 0.9, 0.9], SLOT_COLOR, [0, 0.45, 0], LACK],
  ['box', [3.3, 0.12, 1.05], '#fffdf5', [0, 0.95, 0], LACK],
  ['box', [0.7, 0.24, 0.5], '#e8574d', [-1.1, 1.12, 0], LACK],
  ['ball', [0.5, 0.36, 0.5], '#ffffff', [1.15, 1.12, 0], MATT],
];
/** Münzstapel: So viel zahlt die Kundin. */
const COIN: readonly PropPart[] = [
  ['cyl', [0.42, 0.42, 0.1], '#ffc83d', [0, 0, 0], { ...LACK, detail: 18, emissive: 0.25 }],
];
const MOST_COINS = R.fit + 3;

interface Kit {
  readonly x: number;
  readonly dough: TransformNode;
  readonly inner: TransformNode;
  readonly outer: TransformNode;
  readonly coins: readonly TransformNode[];
}

class PizzateigWirbel extends KitMinigame<TeigLogic, TeigEvent> {
  private readonly kits = new Map<Slot, Kit>();

  constructor() {
    super(INFO, 'teig', TeigLogic, TeigBot);
  }

  protected async build(stage: MinigameStage, _logic: TeigLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'seite', BAR, { zoom: 0.84, targetY: 3.1 });
    await buildArena(stage, BAR, { ort: 'kueche', kulisse: true });
    const count = ctx.players.length;
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const x = (index - (count - 1) / 2) * LANE;
      await stage.pace();
      buildProp(stage, 'pizzatheke', COUNTER, slot, { x, z: -0.9, slotColor });
      this.kits.set(slot, {
        x,
        dough: buildProp(stage, 'teig', DOUGH, slot),
        inner: buildProp(stage, 'innenring', INNER, slot),
        outer: buildProp(stage, 'aussenring', OUTER, slot),
        coins: Array.from({ length: MOST_COINS }, (_, n) => {
          const at = { x: x + 0.45 + (n % 2) * 0.02, y: 1.07 + n * 0.1, z: -1 };
          return buildProp(stage, 'preis', COIN, `${slot}-${n}`, at);
        }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player, { badgeHeight: 0 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: TeigLogic): TeigEvent | null {
    if (input.type !== 'press') return null;
    return input.button === 'a' ? logic.toss(slot) : logic.spin(slot);
  }

  protected override status(slot: Slot, logic: TeigLogic) {
    const me = logic.tosser(slot);
    if (!me || logic.clock.time - me.tornAt > R.tornS) return undefined;
    return logic.clock.time > 1 ? 'gerissen!' : undefined;
  }

  protected onEvent(event: TeigEvent, fx: Sdk.MinigameFx, logic: TeigLogic): void {
    const at = { x: this.kits.get(event.slot)?.x ?? 0, y: HANDS_Y + 0.4, z: -0.6 };
    switch (event.type) {
      case 'toss':
        fx.sound('whoosh', { volume: 0.35 });
        return;
      case 'spin':
        fx.sound('tick', { volume: 0.3, pitch: 1 + (logic.tosser(event.slot)?.spin ?? 0) * 0.15 });
        return;
      case 'small':
        fx.sound('bump', { volume: 0.3 });
        return;
      case 'fit':
        fx.sound('coin');
        fx.burst('sparkle', at);
        return;
      case 'perfect':
        fx.sound('score');
        fx.burst('stars', at);
        return;
      case 'tear':
        fx.sound('buzz', { volume: 0.5 });
        fx.burst('smoke', { ...at, y: 3.2 }, '#f3d9a4');
    }
  }

  protected sync(dt: number, logic: TeigLogic): void {
    const now = logic.clock.time;
    for (const me of logic.tossers) this.syncOne(me, logic, now, dt);
  }

  private syncOne(me: Tosser, logic: TeigLogic, now: number, dt: number): void {
    const { readyAt, size, slot, tornAt, turned, vy, want, y } = me;
    const kit = this.kits.get(slot);
    if (!kit) return;
    const { coins, dough, inner, outer, x } = kit;
    const here = now >= readyAt - 0.35;
    const at = { x, y: HANDS_Y + y, z: -0.75 };
    const wide = size * WIDE;
    dough.setEnabled(here);
    dough.position.set(at.x, at.y, at.z);
    dough.rotation.set(TILT, 0, 0);
    dough.scaling.set(wide, 1.5 - size * 0.55, wide);
    this.spinDots(dough, turned);
    for (const [node, edge] of [
      [inner, want - R.ring],
      [outer, want + R.ring],
    ] as const) {
      node.setEnabled(here);
      node.position.set(at.x, at.y, at.z);
      node.rotation.x = TILT;
      node.scaling.set(edge * WIDE, 1.6, edge * WIDE);
    }
    for (const [n, coin] of coins.entries()) coin.setEnabled(here && n < logic.price(want));
    const torn = now - tornAt < R.tornS;
    const figure = this.figures.get(slot);
    figure?.place(x, 0.15, Math.PI, 0.55);
    figure?.badge.position.set(x - 0.35, 0.5, -1.42);
    figure?.show({ stunned: torn, moving: vy !== null, dashing: false }, dt, this.over);
  }

  /** Nur die Mehlpunkte laufen um, der gekippte Teig selbst bleibt im Bild ruhig. */
  private spinDots(dough: TransformNode, turned: number): void {
    const dots = dough.getChildMeshes().slice(2);
    for (const [n, dot] of dots.entries()) {
      const a = (n / dots.length) * Math.PI * 2 + turned;
      dot.position.set(Math.cos(a) * 0.27, 0.09, Math.sin(a) * 0.27);
    }
  }
}

export const pizzateigWirbel: Sdk.MinigameModule = {
  info: INFO,
  create: () => new PizzateigWirbel(),
};
