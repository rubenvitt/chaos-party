/**
 * Wippen-Streit (MG-028) – Ansicht: genau von der Seite auf eine Riesenwippe über dem Puddingsee.
 * Alle laufen auf einer Linie, leicht versetzt, damit man alle sieht. Die Krone schwebt über der
 * Person ganz oben, die rosa Enden sind mit Zuckerguss glatt.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, fallHeight, isOut, walkerFigureState } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  SLOT_COLOR,
  SlotFigure,
  buildArena,
  buildParts,
  buildProp,
  createCamera,
  type MinigameStage,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { WippeBot } from './bot.ts';
import { WIPPEN_STREIT_INFO as INFO } from './info.ts';
import { WIPPE_RULES as R, WippeLogic, type Seesawer, type WippeEvent } from './logic.ts';

const LAKE = arenaLayout({ form: 'eckig', halfX: R.half + 1.6, halfZ: 2.2 });
/** Höhe des Drehpunkts und halbe Dicke des Bretts. */
const PIVOT = 2.35;
const HALF_THICK = 0.14;
const PUDDING = '#ffd36b';
const GOLD = '#ffc21f';
const ICING = '#ff8fc0';
const LACK = { finish: 'lack', detail: 20 } as const;

const SEA: readonly PropPart[] = [
  ['box', [LAKE.area.halfX * 2 - 2.5, 0.3, LAKE.area.halfZ * 2 - 2.5], PUDDING, [0, 0.15, 0], LACK],
  ...[-6, -3.4, 2.7, 5.4].map((x, n): PropPart => {
    const z = n % 2 ? 0.9 : -1.1;
    return ['ball', [1.3, 0.3, 0.9], '#fff0c9', [x, 0.3, z], LACK];
  }),
  ['cyl', [0.5, 2.6, PIVOT], '#e8574d', [0, PIVOT / 2, 0], { ...LACK, detail: 4 }],
  ['cyl', [0.62, 0.62, 2.3], GOLD, [0, PIVOT, 0], { ...LACK, rot: [Math.PI / 2] }],
];
const END = R.half - R.slickFrom;
const PLANK: readonly PropPart[] = [
  ['box', [R.half * 2, HALF_THICK * 2, 2], '#c98b4f', [], { finish: 'matt' }],
  ...[-1, 1].flatMap((side): PropPart[] => [
    ['box', [END, 0.08, 2.06], ICING, [side * (R.slickFrom + END / 2), HALF_THICK, 0], LACK],
    ['ball', [0.5], '#e0233d', [side * (R.half - 0.05), -0.1, -1], LACK],
  ]),
  ...[-3, -1.5, 1.5, 3].map((x): PropPart => {
    return ['box', [0.1, 0.04, 2.02], '#8a5a3c', [x, HALF_THICK, 0], { finish: 'matt' }];
  }),
];
const CROWN: readonly PropPart[] = [
  ['cyl', [0.7, 0.56, 0.28], GOLD, [0, 0, 0], { ...LACK, emissive: 0.5 }],
  ...[-0.26, 0, 0.26].map((x): PropPart => {
    return ['cyl', [0, 0.24, 0.34], GOLD, [x, 0.28, -0.1], { emissive: 0.6, detail: 8 }];
  }),
];
/** Boxhandschuh, schlägt nach +Z. */
const GLOVE: readonly PropPart[] = [
  ['ball', [0.62, 0.6, 0.7], SLOT_COLOR, [0, 0, 0.5], { ...LACK, emissive: 0.2 }],
  ['cyl', [0.3, 0.3, 0.5], '#ffffff', [0, 0, 0.05], { ...LACK, rot: [Math.PI / 2] }],
];

class WippenStreit extends KitMinigame<WippeLogic, WippeEvent> {
  private props: Record<'plank' | 'crown', TransformNode> | null = null;
  private readonly gloves = new Map<Slot, TransformNode>();

  constructor() {
    super(INFO, 'wippe', WippeLogic, WippeBot);
  }

  protected async build(stage: MinigameStage, _logic: WippeLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'seite', LAKE, { zoom: 0.82, targetY: 3.6 });
    await buildArena(stage, LAKE, { ort: 'kueche', kulisse: true });
    buildParts(stage, stage.node('puddingsee'), SEA, 'puddingsee', 0);
    await stage.pace();
    this.props = {
      plank: buildProp(stage, 'wippe', PLANK, 0, { y: PIVOT }),
      crown: buildProp(stage, 'krone', CROWN, 0, { hidden: true }),
    };
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      this.gloves.set(
        slot,
        buildProp(stage, 'boxhandschuh', GLOVE, slot, { slotColor, hidden: true }),
      );
      this.figures.set(slot, await SlotFigure.create(stage, player, { ringRadius: 0.45 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: WippeLogic): WippeEvent | null {
    if (input.type === 'move') logic.setStick(slot, input.x);
    return input.type === 'press' && input.button === 'a' ? logic.push(slot) : null;
  }

  protected override status(slot: Slot, logic: WippeLogic) {
    return logic.top?.slot === slot ? 'ganz oben' : undefined;
  }

  protected override banner(logic: WippeLogic) {
    return logic.clock.finale ? 'Letzte Wipprunde!' : undefined;
  }

  protected onEvent(event: WippeEvent, fx: Sdk.MinigameFx, logic: WippeLogic): void {
    switch (event.type) {
      case 'finale': {
        fx.sound('buzz');
        return;
      }
      case 'swing': {
        fx.sound('whoosh', { volume: 0.3 });
        return;
      }
      case 'pay': {
        if (event.who === logic.top) fx.sound('coin', { volume: 0.2 });
        return;
      }
      case 'push': {
        const { x } = event.hit;
        fx.sound('bump');
        fx.burst('impact', { x, y: this.footing(logic, x) + 1, z: 0 });
        fx.shake(0.15);
        return;
      }
      case 'fall': {
        fx.sound('splash');
        fx.burst('splash', { x: event.who.x, y: 0.5, z: 0 }, PUDDING);
        return;
      }
      case 'back':
        fx.sound('pop', { volume: 0.4 });
    }
  }

  private footing(logic: WippeLogic, x: number): number {
    return PIVOT + HALF_THICK + logic.heightAt(x);
  }

  protected sync(dt: number, logic: WippeLogic): void {
    const now = logic.clock.time;
    if (this.props) this.props.plank.rotation.z = -logic.tilt;
    for (const [index, who] of logic.crew.entries()) {
      this.syncOne(who, (index - (logic.crew.length - 1) / 2) * 0.42, logic, now, dt);
    }
    const { top } = logic;
    const crown = this.props?.crown;
    crown?.setEnabled(top !== null && !this.over);
    if (!top || !crown) return;
    const lane = (logic.crew.indexOf(top) - (logic.crew.length - 1) / 2) * 0.42;
    crown.position.set(top.x, this.footing(logic, top.x) + 3 + Math.sin(now * 4) * 0.08, lane);
  }

  private syncOne(who: Seesawer, z: number, logic: WippeLogic, now: number, dt: number): void {
    const y = this.footing(logic, who.x) + fallHeight(who, now, 6);
    const figure = this.figures.get(who.slot);
    figure?.place(who.x, z, who.heading, y);
    figure?.show(walkerFigureState(who, now), dt, this.over);
    const glove = this.gloves.get(who.slot);
    const left = who.pushUntil - now;
    glove?.setEnabled(left > 0 && !isOut(who) && !this.over);
    const reach = 0.5 + Math.sin(Math.min(1, left / 0.22) * Math.PI) * 0.5;
    glove?.position.set(who.x + logic.facing(who) * reach, y + 0.85, z - 0.1);
    if (glove) glove.rotation.y = (logic.facing(who) * Math.PI) / 2;
  }
}

export const wippenStreit: Sdk.MinigameModule = {
  info: INFO,
  create: () => new WippenStreit(),
};
