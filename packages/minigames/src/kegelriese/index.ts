/**
 * Kegelriese (MG-164) – Ansicht: Kegelbahn hinter der Riesin oder dem Riesen, hinten stehen die
 * Figuren in Kegelkostümen. Ein Pfeil wächst mit dem Schwung.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, hopHeight, isLaneMoving, isMoving } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  type MinigameStage,
  type PropPart,
  SLOT_COLOR,
  SlotFigure,
  SoloMinigame,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { PinBot } from './bot.ts';
import { KEGELRIESE_INFO as INFO } from './info.ts';
import { PIN_RULES as R, PinLogic, type Pin, type PinEvent } from './logic.ts';

const LANE = arenaLayout({ form: 'eckig', halfX: R.halfX + 0.9, halfZ: 7.4 });
const MATT = { finish: 'matt', detail: 18 } as const;
const LACK = { finish: 'lack', detail: 24 } as const;
const GIANT = 1.55;
const PIN = 0.78;

const PLANKS: readonly PropPart[] = [
  ...[-3, -2, -1, 0, 1, 2, 3].map((n): PropPart => {
    return ['box', [0.94, 0.05, 14], n % 2 ? '#e0b478' : '#edc68f', [n * 0.97, 0.03, 0], LACK];
  }),
  ['box', [0.3, 0.35, 14], '#c94a40', [-R.halfX - 0.3, 0.16, 0], LACK],
  ['box', [0.3, 0.35, 14], '#c94a40', [R.halfX + 0.3, 0.16, 0], LACK],
  ['box', [R.halfX * 2, 0.03, 0.12], '#ffffff', [0, 0.07, R.pitMin - 0.5], MATT],
];
const BALL: readonly PropPart[] = [
  ['ball', [R.ballR * 2], SLOT_COLOR, [0, 0, 0], LACK],
  ['ring', [R.ballR * 2.02, 0.09], '#ffffff', [0, 0, 0], { ...LACK, rot: [0, 0, Math.PI / 2] }],
];
/** Kostüm: bauchiger Rock mit zwei roten Streifen, Kappe oben. */
const COSTUME: readonly PropPart[] = [
  ['cyl', [0.75, 1.05, 0.9], '#ffffff', [0, 0.5, 0], LACK],
  ['cyl', [0.86, 0.92, 0.12], '#e8574d', [0, 0.62, 0], LACK],
  ['ball', [0.5, 0.36, 0.5], '#ffffff', [0, 1.72, 0], LACK],
  ['ball', [0.2], SLOT_COLOR, [0, 1.93, 0], LACK],
];
const CROWN: readonly PropPart[] = [
  ['cyl', [0.7, 0.58, 0.26], '#ffd43b', [0, 0.3, 0], { ...LACK, detail: 10, emissive: 0.35 }],
  ...[0, 1, 2, 3, 4].map((n): PropPart => {
    const [x, z] = [Math.cos(n * 1.257) * 0.29, Math.sin(n * 1.257) * 0.29];
    return ['cyl', [0, 0.22, 0.3], '#ffd43b', [x, 0.56, z], { ...LACK, detail: 6, emissive: 0.35 }];
  }),
];
/** Pfeil, eine Einheit lang nach +z. */
const ARROW: readonly PropPart[] = [
  ['box', [0.34, 0.05, 0.8], '#ffd43b', [0, 0.12, 0.4], { ...LACK, emissive: 0.6 }],
  [
    'cyl',
    [0, 0.9, 0.35],
    '#ffd43b',
    [0, 0.12, 0.95],
    { ...LACK, emissive: 0.6, detail: 4, rot: [Math.PI / 2, Math.PI / 4], scale: [1, 1, 0.1] },
  ],
];

class Kegelriese extends SoloMinigame<PinLogic, PinEvent> {
  private readonly costumes = new Map<Slot, TransformNode>();
  private crowns: readonly TransformNode[] = [];
  private ball: TransformNode | null = null;
  private arrow: TransformNode | null = null;

  constructor() {
    super(INFO, 'kegel', PinLogic, PinBot);
  }

  protected async build(stage: MinigameStage, logic: PinLogic, ctx: Sdk.MinigameContext) {
    const position = { x: 0, y: 7.6, z: -13.6 };
    createCamera(stage, 'fest', LANE, { position, target: { x: 0, y: 0.4, z: 0.2 } });
    await buildArena(stage, LANE, { ort: 'spielzimmer', kulisse: true });
    buildProp(stage, 'kegelbahn', PLANKS, 0, { compact: true });
    this.crowns = logic.crowns.map(({ id }) => {
      return buildProp(stage, 'krone', CROWN, id, { compact: true });
    });
    this.arrow = buildProp(stage, 'schwungpfeil', ARROW, 0, { hidden: true });
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      const solo = logic.isSolo(slot);
      await stage.pace();
      if (solo) this.ball = buildProp(stage, 'kugel', BALL, slot, { slotColor });
      else this.costumes.set(slot, buildProp(stage, 'kostuem', COSTUME, slot, { slotColor }));
      const badgeHeight = solo ? 3.3 : 2.3;
      const figure = await SlotFigure.create(stage, player, { ringRadius: 0.48, badgeHeight });
      figure.root.scaling.scaleInPlace(solo ? GIANT : PIN);
      this.figures.set(slot, figure);
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: PinLogic) {
    if (input.type === 'move') return logic.setStick(slot, input.x, input.y);
    if (input.type === 'pick' || input.button !== 'a') return null;
    return input.type === 'press' ? logic.press(slot) : logic.release(slot);
  }

  protected override status(slot: Slot, logic: PinLogic) {
    const pin = logic.pin(slot);
    if (pin) return logic.isDown(pin) ? 'umgefallen' : undefined;
    if (logic.ball) return 'lenkt nach';
    return logic.windingSince === null
      ? undefined
      : `Schwung ${String(Math.round(logic.power * 100))} %`;
  }

  protected onEvent(event: PinEvent, fx: Sdk.MinigameFx, logic: PinLogic): void {
    switch (event.type) {
      case 'wind': {
        fx.sound('tick', { volume: 0.3, pitch: 0.6 });
        return;
      }
      case 'roll': {
        fx.sound('whoosh', { pitch: 0.6 + event.power * 0.4 });
        return;
      }
      case 'hop': {
        fx.sound('pop', { volume: 0.4, pitch: 1.4 });
        return;
      }
      case 'up': {
        fx.sound('pop', { volume: 0.3, pitch: 0.8 });
        return;
      }
      case 'crown': {
        fx.sound('coin');
        fx.burst('sparkle', { x: event.at.x, y: 0.7, z: event.at.z }, '#ffd43b');
        return;
      }
      case 'fell': {
        fx.sound('hit', { pitch: event.chain ? 1.4 : 1 });
        fx.burst('impact', { x: event.who.x, y: 0.6, z: event.who.z });
        fx.shake(0.12);
        return;
      }
      case 'strike': {
        fx.sound('score');
        fx.burst('confetti', { x: logic.ball?.x ?? 0, y: 1.2, z: 3 });
        fx.shake(0.25);
      }
    }
  }

  protected sync(dt: number, logic: PinLogic): void {
    const { giant } = logic;
    const now = logic.clock.time;
    const winding = logic.windingSince !== null && !this.over;
    const lean = winding ? -0.35 * logic.power : 0;
    const boss = this.figures.get(logic.solo);
    boss?.place(giant.x, R.giantZ - 0.3, this.over ? Math.PI : 0);
    if (boss) boss.root.rotation.x = lean;
    const walks = isLaneMoving({ x: 0, facing: 1, stickX: giant.stickX }) && !logic.ball;
    boss?.show({ stunned: false, moving: walks }, dt, this.over);
    const { ball } = logic;
    if (this.ball) {
      // Wartet in der Hand, sonst rollt sie.
      const at = ball ?? { x: giant.x + 0.75, z: R.giantZ + 0.5 - logic.power * 1.1 };
      this.ball.position.set(at.x, R.ballR + 0.05, at.z);
      if (ball) this.ball.rotation.x += (ball.vz * dt) / R.ballR;
    }
    this.arrow?.setEnabled(winding);
    this.arrow?.position.set(giant.x, 0, R.giantZ + 0.8);
    this.arrow?.scaling.set(1, 1, 1 + logic.power * 3.4);
    for (const { id, readyAt, x, z } of logic.crowns) {
      const node = this.crowns[id];
      node?.setEnabled(now >= readyAt);
      node?.position.set(x, 0.05 + Math.sin(now * 3 + id) * 0.08, z);
      if (node) node.rotation.y = now * 1.5;
    }
    for (const pin of logic.pins) this.syncPin(pin, dt, logic);
  }

  private syncPin(pin: Pin, dt: number, logic: PinLogic): void {
    const { slot, x, z } = pin;
    const now = logic.clock.time;
    const down = logic.isDown(pin) && !this.over;
    const y = down ? 0 : hopHeight(pin, now, 1.1);
    const heading = this.over ? Math.PI : pin.heading;
    const figure = this.figures.get(slot);
    figure?.place(x, z, heading, y);
    figure?.show({ stunned: down, moving: isMoving(pin), dashing: y > 0 }, dt, this.over);
    const costume = this.costumes.get(slot);
    costume?.position.set(x, down ? 0.4 : y, z);
    // Umgekippt in Fallrichtung.
    costume?.rotation.set(
      down ? pin.fallZ * 1.5 : 0,
      down ? 0 : heading,
      down ? -pin.fallX * 1.5 : 0,
    );
  }
}

export const kegelriese: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Kegelriese(),
};
