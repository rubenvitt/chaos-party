/**
 * Tablett-Kellner (MG-071) – Ansicht: das Lokal fast von oben. Jedes Tablett ist groß genug, dass
 * man die Gläser darauf rutschen sieht. Tische, die etwas wollen, leuchten, und der Gast winkt.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, walkerFigureState } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  KitMinigame,
  type MinigameStage,
  type PropPart,
  SLOT_COLOR,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { KellnerBot } from './bot.ts';
import { TABLETT_KELLNER_INFO as INFO } from './info.ts';
import {
  countGlasses,
  KELLNER_RULES as R,
  KellnerLogic,
  SEATS,
  trayRoom,
  type KellnerEvent,
  type Waiter,
} from './logic.ts';

const ROOM = arenaLayout({ form: 'eckig', halfX: R.bounds.halfX, halfZ: R.bounds.halfZ });
/** Radius des Tabletts in der Welt. */
const TRAY = 0.78;
const WOOD = '#a5693a';
const MATT = { finish: 'matt', detail: 16 } as const;
const LACK = { finish: 'lack', detail: 20 } as const;

const TABLE: readonly PropPart[] = [
  ['cyl', [R.tableR * 2, R.tableR * 2, 0.12], '#ffffff', [0, 0.9, 0], MATT],
  ['cyl', [R.tableR * 1.5, R.tableR * 1.5, 0.02], '#8fc7ea', [0, 0.97, 0], MATT],
  ['cyl', [0.22, 0.4, 0.9], WOOD, [0, 0.45, 0], MATT],
];
/** Leuchtende Decke und Glocke eines Tisches, der etwas will. */
const WANTS: readonly PropPart[] = [
  ['cyl', [R.tableR * 2.1, R.tableR * 2.1, 0.06], '#ffd43b', [0, 1, 0], { emissive: 0.55 }],
  ['ring', [R.tableR * 2.9, 0.12], '#ffd43b', [0, 0.06, 0], { emissive: 0.7, detail: 28 }],
];
const GUEST: readonly PropPart[] = [
  ['ball', [0.72, 0.8, 0.6], '#5b8def', [0, 0.75, 0], MATT],
  ['ball', [0.5], '#f2c199', [0, 1.35, 0], MATT],
  ['ball', [0.54, 0.3, 0.54], '#6b4428', [0, 1.5, 0.03], MATT],
];
const HAND: readonly PropPart[] = [
  ['cyl', [0.13, 0.15, 0.7], '#5b8def', [0, 0.35, 0], MATT],
  ['ball', [0.28], '#f2c199', [0, 0.78, 0], MATT],
];
const COUNTER: readonly PropPart[] = [
  ['cyl', [R.counterR * 2, R.counterR * 1.9, 1], WOOD, [0, 0.5, 0], { ...MATT, detail: 28 }],
  ['cyl', [R.counterR * 2.1, R.counterR * 2.1, 0.1], '#e8574d', [0, 1.02, 0], LACK],
  ...[0, 1, 2, 3, 4].map((n): PropPart => {
    const a = (n / 5) * Math.PI * 2;
    const at = [Math.cos(a) * 0.55, 1.25, Math.sin(a) * 0.55];
    return ['cyl', [0.26, 0.2, 0.4], '#ff9f43', at, { ...LACK, detail: 10 }];
  }),
];
const PLATTER: readonly PropPart[] = [
  ['cyl', [TRAY * 2, TRAY * 1.9, 0.08], '#dfe6ee', [0, 0, 0], { finish: 'metall', detail: 28 }],
  ['ring', [TRAY * 2, 0.1], SLOT_COLOR, [0, 0.05, 0], { ...LACK, detail: 28 }],
];
const GLASS: readonly PropPart[] = [
  ['cyl', [0.36, 0.26, 0.42], '#ffffff', [0, 0.25, 0], { ...LACK, detail: 12 }],
  ['cyl', [0.29, 0.29, 0.04], '#ff7a1f', [0, 0.46, 0], { ...MATT, detail: 12 }],
];

interface Service {
  readonly tray: TransformNode;
  readonly glasses: readonly TransformNode[];
}

class TablettKellner extends KitMinigame<KellnerLogic, KellnerEvent> {
  private readonly services = new Map<Slot, Service>();
  private tables: { readonly wants: TransformNode; readonly hand: TransformNode }[] = [];

  constructor() {
    super(INFO, 'kellner', KellnerLogic, KellnerBot);
  }

  protected async build(stage: MinigameStage, _logic: KellnerLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'draufsicht', ROOM, { zoom: 0.67 });
    await buildArena(stage, ROOM, { ort: 'kueche', kulisse: true });
    buildProp(stage, 'tresen', COUNTER, 0);
    for (const [id, { x, z }] of R.tables.entries()) {
      await stage.pace();
      buildProp(stage, 'gasttisch', TABLE, id, { x, z });
      // Der Gast sitzt zur Wand hin, damit er niemandem im Weg ist.
      const [gx, gz] = [x + Math.sign(x) * 0.95, x === 0 ? z + Math.sign(z) * 0.95 : z];
      buildProp(stage, 'gast', GUEST, id, { x: gx, z: gz });
      this.tables.push({
        wants: buildProp(stage, 'bestellung', WANTS, id, { x, z, hidden: true }),
        hand: buildProp(stage, 'winkarm', HAND, id, { x: gx + 0.35, y: 0.9, z: gz }),
      });
    }
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      const tray = buildProp(stage, 'tablett', PLATTER, slot, { slotColor });
      this.services.set(slot, {
        tray,
        glasses: SEATS.map((_, n) =>
          buildProp(stage, 'trinkglas', GLASS, `${String(slot)}-${String(n)}`, { parent: tray }),
        ),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player, { ringRadius: R.body }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: KellnerLogic): null {
    return input.type === 'move' ? logic.setStick(slot, input.x, input.y) : null;
  }

  protected override status(slot: Slot, logic: KellnerLogic) {
    const me = logic.waiter(slot);
    if (!me) return undefined;
    const count = countGlasses(me);
    if (count === 0) return 'Nachschub holen';
    return trayRoom(me) < 0.15 ? 'Vorsicht!' : `${String(count)} Gläser`;
  }

  protected onEvent(event: KellnerEvent, fx: Sdk.MinigameFx, logic: KellnerLogic): void {
    if (event.type === 'wave') {
      fx.sound('tick', { pitch: 1.5, volume: 0.5 });
      return;
    }
    const me = logic.waiter(event.slot);
    const at = { x: me?.x ?? 0, y: 1.2, z: me?.z ?? 0 };
    switch (event.type) {
      case 'load': {
        fx.sound('pop', { volume: 0.5 });
        return;
      }
      case 'bump': {
        fx.sound('bump', { volume: 0.6 });
        fx.burst('impact', at);
        return;
      }
      case 'spill': {
        fx.sound('hit', { pitch: 1.7, volume: 0.6 });
        fx.burst('splash', { ...at, y: 0.5 }, '#ff9f43');
        return;
      }
      case 'serve': {
        const { count, table } = event;
        fx.sound(count === R.glasses ? 'score' : 'coin', { pitch: 0.8 + count * 0.07 });
        fx.burst('sparkle', { x: table.x, y: 1.3, z: table.z }, '#ffd43b');
      }
    }
  }

  protected sync(dt: number, logic: KellnerLogic): void {
    const now = logic.clock.time;
    for (const [id, { hand, wants }] of this.tables.entries()) {
      const waving = Boolean(logic.tables[id]?.waving) && !this.over;
      wants.setEnabled(waving);
      hand.rotation.z = waving ? Math.sin(now * 11 + id) * 0.55 : -2.6;
    }
    for (const who of logic.waiters) this.syncOne(who, now, dt);
  }

  private syncOne(who: Waiter, now: number, dt: number): void {
    const service = this.services.get(who.slot);
    const figure = this.figures.get(who.slot);
    if (!service || !figure) return;
    const { glasses, tray } = service;
    figure.place(who.x, who.z, who.heading);
    figure.show(walkerFigureState(who, now), dt, this.over);
    tray.setEnabled(!this.over);
    tray.position.set(
      who.x + Math.sin(who.heading) * 0.8,
      1.35,
      who.z + Math.cos(who.heading) * 0.8,
    );
    for (const [n, seat] of SEATS.entries()) {
      const glass = glasses[n];
      glass?.setEnabled(Boolean(who.glasses[n]));
      const [x, z] = [seat.x + who.tray.x, seat.z + who.tray.z];
      glass?.position.set(x * TRAY, 0.04, z * TRAY);
    }
  }
}

export const tablettKellner: Sdk.MinigameModule = {
  info: INFO,
  create: () => new TablettKellner(),
};
