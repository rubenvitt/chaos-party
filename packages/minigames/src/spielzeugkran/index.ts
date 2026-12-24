/**
 * Spielzeugkran (MG-080) – Ansicht: genau von der Seite auf eine Palette im Spielzimmer. Alle vier
 * Krane laufen auf eigenen Schienen darüber, die Fahrer sitzen an den Enden. Jede Kiste trägt die
 * Farbe ihres Besitzers.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  KitMinigame,
  type MinigameStage,
  type NodePool,
  type PropPart,
  propPool,
  SLOT_COLOR,
  SlotFigure,
  TumbleView,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { KranBot } from './bot.ts';
import { SPIELZEUGKRAN_INFO as INFO } from './info.ts';
import { KRAN_RULES as R, KranLogic, type Crane, type Crate, type KranEvent } from './logic.ts';

const ROOM = arenaLayout({ form: 'eckig', halfX: 7, halfZ: 2 });
/** Höhe der untersten Schiene und Abstand der nächsten: So hängen die Kisten nie ineinander. */
const RAIL = 7;
const GAP = 1;
const WOOD = '#e2b47c';
const MATT = { finish: 'matt', detail: 14 } as const;
const LACK = { finish: 'lack', detail: 16 } as const;

const PALLET: readonly PropPart[] = [
  ['box', [R.pallet.w, 0.12, 1.3], WOOD, [0, 0.24, 0], MATT],
  ...[-1.5, 0, 1.5].map((x): PropPart => {
    return ['box', [0.4, 0.18, 1.3], '#a5693a', [x, 0.09, 0], MATT];
  }),
];
const TRACK: readonly PropPart[] = [
  ['box', [R.halfX * 2 + 4, 0.12, 0.16], '#8b97a6', [0, 0, 0], { finish: 'metall' }],
];
const TROLLEY: readonly PropPart[] = [
  ['box', [1.15, 0.3, 0.7], SLOT_COLOR, [0, 0.16, 0], LACK],
  ['cyl', [0.3, 0.3, 0.12], '#3a3345', [-0.36, 0.02, -0.38], { ...LACK, rot: [1.57] }],
  ['cyl', [0.3, 0.3, 0.12], '#3a3345', [0.36, 0.02, -0.38], { ...LACK, rot: [1.57] }],
];
/** Seil der Länge 1 nach unten. */
const CABLE: readonly PropPart[] = [
  ['cyl', [0.1, 0.1, 1], '#3a3345', [0, -0.5, 0], { ...MATT, detail: 8 }],
];
/** Kiste mit Breite 1, Ursprung ist die Mitte der Unterkante. */
const CRATE: readonly PropPart[] = [
  ['box', [1, R.crateH, 0.86], SLOT_COLOR, [0, R.crateH / 2, 0], LACK],
  ['box', [0.86, 0.1, 0.9], '#ffffff', [0, R.crateH * 0.8, 0], LACK],
  ['box', [0.86, 0.1, 0.9], '#ffffff', [0, R.crateH * 0.2, 0], LACK],
];
const TRUCK: readonly PropPart[] = [
  ['box', [4.2, 0.25, 1.4], '#e8574d', [0, 0.65, 0], LACK],
  ['box', [1.1, 1.3, 1.4], '#e8574d', [2.65, 1.15, 0], LACK],
  ['box', [0.5, 0.5, 1.42], '#bfe6ff', [2.95, 1.45, 0], LACK],
  ...[-1.4, 0.9, 2.6].map((x): PropPart => {
    return ['cyl', [0.75, 0.75, 1.5], '#3a3345', [x, 0.38, 0], { ...LACK, rot: [1.57] }];
  }),
];

type Rig = Record<'trolley' | 'cable', TransformNode> & {
  readonly y: number;
  readonly z: number;
  /** Wo der Fahrer sitzt (x). */
  readonly seat: number;
  readonly crates: NodePool<TransformNode>;
};
/** Schlüssel der hängenden Kiste im Vorrat (echte Nummern beginnen bei 1). */
const HANGING = 0;

class Spielzeugkran extends KitMinigame<KranLogic, KranEvent> {
  private readonly rigs = new Map<Slot, Rig>();
  private truck: TransformNode | null = null;
  /** Kisten, die mit dem Laster wegfahren, mit ihrem Abstand zu ihm. */
  private cargo: { readonly crate: Crate; readonly node: TransformNode }[] = [];
  private readonly tumbles = new TumbleView();
  private readonly tumbling = new Set<number>();

  constructor() {
    super(INFO, 'kran', KranLogic, KranBot);
  }

  protected async build(stage: MinigameStage, _logic: KranLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'seite', ROOM, { zoom: 0.98, targetY: 4.9 });
    await buildArena(stage, ROOM, { ort: 'spielzimmer', kulisse: true });
    buildProp(stage, 'palette', PALLET, 0);
    this.truck = buildProp(stage, 'laster', TRUCK, 0, { hidden: true });
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const [y, z] = [RAIL + index * GAP, index * 0.12 - 0.2];
      await stage.pace();
      buildProp(stage, 'kranschiene', TRACK, slot, { y, z });
      const parts = CRATE.map((part): PropPart => {
        const [shape, size, color, at, look] = part;
        return [shape, size, color === SLOT_COLOR ? slotColor : color, at ?? [], look ?? {}];
      });
      this.rigs.set(slot, {
        ...{ y, z, seat: (index % 2 ? 1 : -1) * (R.halfX + 1.5) },
        trolley: buildProp(stage, 'laufkatze', TROLLEY, slot, { y, z, slotColor }),
        cable: buildProp(stage, 'kranseil', CABLE, slot, { y, z }),
        crates: await propPool(stage, 'kiste', parts, 9),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player, { badgeHeight: 1.7 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: KranLogic): KranEvent | null {
    if (input.type === 'move') return logic.setStick(slot, input.x);
    return input.type === 'press' && input.button === 'a' ? logic.drop(slot) : null;
  }

  protected override status(slot: Slot, logic: KranLogic) {
    const pending = logic.pending(slot);
    return pending > 0 ? `+${String(pending)} im Turm` : undefined;
  }

  protected override banner(logic: KranLogic) {
    return logic.driving ? 'Turm voll! Ab damit!' : undefined;
  }

  protected onEvent(event: KranEvent, fx: Sdk.MinigameFx): void {
    switch (event.type) {
      case 'drop': {
        fx.sound('whoosh', { volume: 0.3 });
        return;
      }
      case 'miss': {
        fx.sound('bump', { volume: 0.5 });
        fx.burst('dust', { x: event.x, y: 0.3, z: 0 });
        return;
      }
      case 'land': {
        const { layer, x, y } = event.crate;
        fx.sound('hit', { volume: 0.6, pitch: 0.7 + layer * 0.12 });
        fx.burst('dust', { x, y, z: -0.5 });
        return;
      }
      case 'topple': {
        fx.sound('fall');
        fx.shake(0.1 + Math.min(0.3, event.crates.length * 0.06));
        for (const crate of event.crates) {
          const pool = crate.slot === null ? undefined : this.rigs.get(crate.slot)?.crates;
          const node = pool?.acquire(crate.id);
          if (!pool || !node) continue;
          this.lay(node, crate);
          this.tumbling.add(crate.id);
          const done = () => {
            this.tumbling.delete(crate.id);
            pool.release(crate.id);
          };
          this.tumbles.add({ node, side: event.side, done });
        }
        return;
      }
      case 'truck': {
        fx.sound('score');
        fx.sound('cheer', { volume: 0.6 });
        fx.burst('confetti', { x: 0, y: 4.4, z: -0.4 });
        this.cargo = event.crates.flatMap((crate) => {
          const node =
            crate.slot === null ? null : this.rigs.get(crate.slot)?.crates.acquire(crate.id);
          return node ? [{ crate, node }] : [];
        });
      }
    }
  }

  private lay(node: TransformNode, { w, x, y }: { w: number; x: number; y: number }): void {
    node.position.set(x, y, 0);
    node.scaling.x = w;
  }

  protected sync(dt: number, logic: KranLogic): void {
    const now = logic.clock.time;
    this.tumbles.step(dt);
    const live = new Set<number>(this.tumbling);
    this.drive(logic, live, now);
    for (const crate of logic.tower) {
      if (crate.slot === null) continue;
      live.add(crate.id);
      const node = this.rigs.get(crate.slot)?.crates.acquire(crate.id);
      if (node) this.lay(node, crate);
    }
    for (const crane of logic.cranes) this.syncOne(crane, logic.height + R.pallet.h, live, dt);
  }

  /** Der Laster nimmt den vollen Turm mit nach rechts. */
  private drive(logic: KranLogic, live: Set<number>, now: number): void {
    const { truck } = this;
    truck?.setEnabled(logic.driving && !this.over);
    if (!logic.driving || this.over) {
      this.cargo = [];
      return;
    }
    const gone = 1 - (logic.truckUntil - now) / R.truckS;
    const x = gone * gone * 13;
    truck?.position.set(x, 0, 0);
    for (const { crate, node } of this.cargo) {
      live.add(crate.id);
      this.lay(node, { ...crate, x: crate.x + x, y: crate.y + 0.48 });
    }
  }

  private syncOne(crane: Crane, height: number, live: Set<number>, dt: number): void {
    const rig = this.rigs.get(crane.slot);
    const figure = this.figures.get(crane.slot);
    if (!rig || !figure) return;
    const { cable, crates, seat, trolley, y, z } = rig;
    const { falling, load, sway, x } = crane;
    trolley.position.x = x;
    const lift = y - RAIL;
    const top = R.hang + R.crateH + lift;
    const length = y - (load === null ? top + 0.9 : top);
    cable.position.x = x;
    cable.scaling.y = Math.hypot(length, sway);
    cable.rotation.z = Math.atan2(sway, length);
    const keep = new Set(live);
    if (load !== null && !this.over) {
      keep.add(HANGING);
      const node = crates.acquire(HANGING);
      this.lay(node, { x: x + sway, y: R.hang + lift, w: load });
      node.position.z = z;
    }
    if (falling) {
      keep.add(falling.id);
      // Von höheren Schienen fällt es im selben Takt, nur ein Stück weiter.
      const part = Math.max(0, falling.y - height) / Math.max(0.1, R.hang - height);
      this.lay(crates.acquire(falling.id), { ...falling, y: falling.y + lift * part });
    }
    crates.retain(keep);
    figure.place(seat, z, Math.PI, y + 0.06);
    figure.show({ stunned: false, moving: false }, dt, this.over);
  }
}

export const spielzeugkran: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Spielzeugkran(),
};
