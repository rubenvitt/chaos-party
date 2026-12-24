/**
 * Kletterbaum (MG-084) – Ansicht: von vorn auf den dicken Stamm, die Kamera steigt mit der Gruppe.
 * Eine rote Säule zeigt, wo gleich Nüsse prasseln. Über jedem steht, wie viel Kraft er noch hat.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  GroupView,
  KitMinigame,
  type MinigameStage,
  type NodePool,
  type PropPart,
  propPool,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { KletterBot } from './bot.ts';
import { KLETTERBAUM_INFO as INFO } from './info.ts';
import { KLETTER_RULES as R, KletterLogic, type Climber, type KletterEvent } from './logic.ts';

const CLEARING = arenaLayout({ form: 'eckig', halfX: 7, halfZ: 5 });
/** Bildmitte (Höhe) und wie weit man von dort nach oben und unten sieht. */
const MID = 6;
const SEES = 8.5;
const BARK_GAP = 3;
const MATT = { finish: 'matt', detail: 12 } as const;

const TRUNK: readonly PropPart[] = [
  ['cyl', [13, 13, 26], '#8a5a3c', [0, 9, 0], { finish: 'matt', detail: 28, scale: [1, 1, 0.35] }],
];
/** Rindenfurchen: An ihnen sieht man, dass es aufwärts geht. */
const BARK: readonly PropPart[] = [
  ['box', [0.22, 1.7, 0.12], '#6b4128', [-4.2, 0, 0.55], MATT],
  ['box', [0.2, 1.4, 0.12], '#6b4128', [-1.4, 1.2, 0.05], MATT],
  ['box', [0.24, 1.8, 0.12], '#a06c48', [1.6, 0.2, 0.05], MATT],
  ['box', [0.2, 1.5, 0.12], '#6b4128', [4.4, 1.3, 0.6], MATT],
];
const THICK: readonly PropPart[] = [
  ['cyl', [0.42, 0.5, 2.6], '#5b3d22', [0, 0, 0], { ...MATT, rot: [0, 0, Math.PI / 2] }],
  ['ball', [1, 0.7, 0.8], '#4fa83d', [1.1, 0.35, 0.1], MATT],
  ['ball', [0.8, 0.6, 0.7], '#6cc64f', [-1.1, 0.3, 0.1], MATT],
];
const THIN: readonly PropPart[] = [
  ['cyl', [0.16, 0.2, 2.2], '#e0b56a', [0, 0, 0], { ...MATT, rot: [0, 0, Math.PI / 2] }],
  ['ball', [0.5, 0.3, 0.4], '#c4e07a', [0.95, 0.2, 0], MATT],
];
const WARN: readonly PropPart[] = [
  ['box', [R.nuts.halfX * 2, SEES * 2, 0.05], '#ff5a3c', [0, 0, 0], { alpha: 0.28, emissive: 0.5 }],
  ['ball', [0.9, 0.9, 0.8], '#c4622d', [0, SEES - 2.4, -0.4], MATT],
  ['ball', [0.62], '#e08a4f', [0, SEES - 1.8, -0.7], MATT],
  ['ball', [0.5, 1.2, 0.5], '#a34e20', [0.6, SEES - 2, 0], MATT],
];
const NUTS: readonly PropPart[] = [
  [-0.6, 0],
  [0.3, 0.9],
  [-0.1, 2],
  [0.7, 2.6],
  [-0.5, 3.4],
].map(([x = 0, y = 0]): PropPart => ['ball', [0.42, 0.5, 0.42], '#b0703a', [x, y, 0], MATT]);
const BAR_BACK: readonly PropPart[] = [
  ['box', [1.3, 0.22, 0.06], '#2b2118', [0, 0, 0.02]],
  ['box', [0.34, 0.24, 0.05], '#ff3b30', [-0.48, 0, 0], { emissive: 0.4 }],
];
const BAR: readonly PropPart[] = [
  ['box', [1.2, 0.15, 0.06], '#4fd66a', [0.6, 0, -0.02], { emissive: 0.6 }],
];
const HOUSE: readonly PropPart[] = [
  ['box', [9, 0.3, 1.6], '#d9a566', [0, 0, 0], MATT],
  ['box', [4.4, 2.2, 1], '#e8574d', [0, 1.3, 0.6], MATT],
  ['cyl', [0, 5.6, 1.6], '#ffd43b', [0, 3.2, 0.6], { ...MATT, detail: 4, rot: [0, 0.785, 0] }],
  ['box', [1, 1.5, 0.1], '#5b3d22', [0, 0.95, 0.05], MATT],
];

interface Gear {
  readonly back: TransformNode;
  readonly bar: TransformNode;
}

class Kletterbaum extends KitMinigame<KletterLogic, KletterEvent> {
  private readonly view = new GroupView({ ahead: 1.5, lead: 4.5 });
  private readonly gear = new Map<Slot, Gear>();
  private bark: NodePool<TransformNode> | null = null;
  private thick: NodePool<TransformNode> | null = null;
  private thin: NodePool<TransformNode> | null = null;
  private warn: NodePool<TransformNode> | null = null;
  private nuts: NodePool<TransformNode> | null = null;
  private house: TransformNode | null = null;
  private ground: TransformNode | null = null;

  constructor() {
    super(INFO, 'kletter', KletterLogic, KletterBot);
  }

  protected async build(stage: MinigameStage, _logic: KletterLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', CLEARING, {
      position: { x: 0, y: MID + 1, z: -19 },
      target: { x: 0, y: MID, z: 0 },
    });
    const { root } = await buildArena(stage, CLEARING, { ort: 'wald', kulisse: true });
    this.ground = root;
    buildProp(stage, 'baumstamm', TRUNK, 0, { z: 2.5 });
    this.bark = await propPool(stage, 'baumrinde', BARK, 8);
    this.thick = await propPool(stage, 'ast', THICK, 7);
    this.thin = await propPool(stage, 'ast', THIN, 7);
    this.warn = await propPool(stage, 'nusswarnung', WARN, 2);
    this.nuts = await propPool(stage, 'nusshagel', NUTS, 2);
    this.house = buildProp(stage, 'baumhaus', HOUSE, 0, { z: -0.2, hidden: true });
    for (const player of ctx.players) {
      const { slot } = player;
      await stage.pace();
      const back = buildProp(stage, 'kraftbalken', BAR_BACK, slot);
      const bar = buildProp(stage, 'kraftbalken', BAR, `${String(slot)}k`, { parent: back });
      bar.position.x = -0.6;
      this.gear.set(slot, { back, bar });
      this.figures.set(slot, await SlotFigure.create(stage, player, { badgeHeight: 2.55 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: KletterLogic): null {
    if (input.type === 'move') logic.steer(slot, input.x, input.y);
    else if (input.type !== 'pick' && input.button === 'a') {
      logic.cling(slot, input.type === 'press');
    }
    return null;
  }

  protected override status(slot: Slot, logic: KletterLogic) {
    const me = logic.climber(slot);
    if (!me) return undefined;
    if (me.slideTo !== null) return 'rutscht ab';
    if (me.on) return me.on.thin ? 'Ast knackt' : 'verschnauft';
    if (me.clinging) return 'hält sich fest';
    return me.power < 0.25 ? 'gleich platt' : undefined;
  }

  protected onEvent(event: KletterEvent, fx: Sdk.MinigameFx, logic: KletterLogic): void {
    switch (event.type) {
      case 'warn':
        fx.sound('buzz', { volume: 0.4, pitch: 1.4 });
        return;
      case 'nuts':
        fx.sound('hit', { volume: 0.4, pitch: 1.3 });
        return;
      case 'snap':
        fx.sound('pop', { volume: 0.6, pitch: 0.6 });
        fx.burst('dust', { x: event.branch.x, y: this.heightOf(event.branch.y), z: -0.6 });
        return;
    }
    const me = logic.climber(event.slot);
    const at = { x: me?.x ?? 0, y: this.heightOf(me?.distance ?? 0) + 0.8, z: -1 };
    switch (event.type) {
      case 'rest':
        fx.sound('tick', { volume: 0.4 });
        return;
      case 'held':
        fx.sound('bump', { volume: 0.4 });
        return;
      case 'hit':
        fx.sound('fall', { volume: 0.7 });
        fx.burst('stars', at);
        fx.shake(0.1);
        return;
      case 'tired':
        fx.sound('lose', { volume: 0.4 });
        return;
      case 'finish':
        fx.sound('cheer');
        fx.burst('confetti', { ...at, y: at.y + 1 });
    }
  }

  /** Höhe im Bild zu einer Höhe am Baum. */
  private heightOf(distance: number): number {
    return this.view.place(distance) + MID;
  }

  protected sync(dt: number, logic: KletterLogic, stage: MinigameStage): void {
    this.view.update(logic.climbers, dt, stage.ctx.testMode || dt === 0);
    // Unten bleibt die Lichtung im Bild, bis alle hoch genug sind.
    this.view.anchor = Math.max(this.view.anchor, MID);
    this.ground?.position.set(0, Math.max(-30, this.heightOf(0)), 0);
    const shown = (y: number) => Math.abs(this.view.place(y)) < SEES;
    const furrows = new Set<number>();
    const first = Math.max(0, Math.ceil((this.view.anchor - SEES) / BARK_GAP));
    for (let n = first; shown(n * BARK_GAP); n++) {
      furrows.add(n);
      this.bark?.acquire(n).position.set(n % 2 ? 0.7 : -0.5, this.heightOf(n * BARK_GAP), 0);
    }
    this.bark?.retain(furrows);
    const [thick, thin] = [new Set<number>(), new Set<number>()];
    for (const { breaksAt, broken, id, thin: weak, x, y } of logic.branches) {
      if (broken || !shown(y)) continue;
      (weak ? thin : thick).add(id);
      const node = (weak ? this.thin : this.thick)?.acquire(id);
      const shiver = breaksAt > 0 ? Math.sin(logic.clock.time * 45) * 0.06 : 0;
      node?.position.set(x, this.heightOf(y) - 0.15 + shiver, -0.55);
    }
    this.thick?.retain(thick);
    this.thin?.retain(thin);
    this.syncNuts(logic);
    this.house?.setEnabled(shown(R.course + 1) || shown(R.course));
    this.house?.position.set(0, this.heightOf(R.course) - 0.1, -0.2);
    for (const climber of logic.climbers) this.syncOne(climber, logic, dt);
  }

  private syncNuts(logic: KletterLogic): void {
    const now = logic.clock.time;
    const [warned, falling] = [new Set<number>(), new Set<number>()];
    for (const { at, id, x } of this.over ? [] : logic.falls) {
      if (now < at) {
        warned.add(id);
        this.warn?.acquire(id).position.set(x, MID, -0.75);
      } else {
        falling.add(id);
        const y = MID + SEES - ((now - at) / R.nuts.lastS) * SEES * 2.2;
        this.nuts?.acquire(id).position.set(x, y, -1.4);
      }
    }
    this.warn?.retain(warned);
    this.nuts?.retain(falling);
  }

  private syncOne(climber: Climber, logic: KletterLogic, dt: number): void {
    const { slot, x } = climber;
    const figure = this.figures.get(slot);
    const gear = this.gear.get(slot);
    if (!figure || !gear) return;
    const y = Math.max(0, this.heightOf(climber.distance));
    const stunned = climber.slideTo !== null || logic.clock.time < climber.stunUntil;
    const moving = Math.hypot(climber.stick.x, climber.stick.y) > 0.25 && !climber.clinging;
    // Auf dem Ast dreht man sich zum Publikum, sonst schaut man den Stamm an.
    figure.place(x, -1, climber.on ? Math.PI : 0, y);
    figure.root.rotation.z = moving && !stunned ? Math.sin(logic.clock.time * 11) * 0.12 : 0;
    figure.show({ stunned, moving, dashing: climber.clinging }, dt, this.over);
    gear.back.setEnabled(!this.over);
    gear.back.position.set(x, y + 1.95, -1.5);
    gear.bar.scaling.x = Math.max(0.02, climber.power);
  }
}

export const kletterbaum: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Kletterbaum(),
};
