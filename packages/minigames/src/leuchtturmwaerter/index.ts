/**
 * Leuchtturmwärter (MG-165) – Ansicht: runde Bucht mit Leuchtturm in der Mitte, der Lichtkegel
 * streicht über das Wasser. Enten tragen Schwimmringe in ihrer Farbe.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, isMoving } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  type MinigameStage,
  type PropPart,
  SLOT_COLOR,
  SlotFigure,
  SoloMinigame,
  STATE_COLOR,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { LightBot } from './bot.ts';
import { LEUCHTTURMWAERTER_INFO as INFO } from './info.ts';
import { LIGHT_RULES as R, LightLogic, type Duck, type LightEvent } from './logic.ts';

const BAY = arenaLayout({ form: 'rund', radius: R.shore + 0.7 });
const MATT = { finish: 'matt', detail: 24 } as const;
const LACK = { finish: 'lack', detail: 24 } as const;
const BEAM = Math.tan(R.half) * R.shore * 2;
const TOWER = 2.1;
const DUCK = 0.68;

const SEA: readonly PropPart[] = [
  ['disc', [R.shore * 2 + 0.7], '#2f6fa8', [0, 0.05, 0], { ...LACK, detail: 48 }],
  ['ring', [R.shore * 2 - 0.9, 0.08], '#8fd0ee', [0, 0.08, 0], { ...MATT, detail: 48 }],
  ['ring', [R.shore * 1.25, 0.06], '#5ba6d6', [0, 0.07, 0], { ...MATT, detail: 48 }],
];
const LIGHTHOUSE: readonly PropPart[] = [
  ['cyl', [R.island * 1.7, R.island * 2, 0.4], '#f2d79a', [0, 0.2, 0], MATT],
  ['cyl', [1.05, 1.2, 0.6], '#ffffff', [0, 0.65, 0], LACK],
  ['cyl', [0.98, 1.05, 0.55], '#e8574d', [0, 1.2, 0], LACK],
  ['cyl', [0.94, 0.98, 0.5], '#ffffff', [0, 1.7, 0], LACK],
  ['cyl', [1.4, 1.4, 0.14], '#3d4758', [0, TOWER - 0.07, 0], LACK],
];
/** Lichtkegel nach +z. */
const LIGHT: readonly PropPart[] = [
  [
    'cyl',
    [BEAM, 0.3, R.shore],
    '#fff0a0',
    [0, 0.35, R.shore / 2],
    { rot: [Math.PI / 2], scale: [1, 1, 0.08], alpha: 0.5, emissive: 1, detail: 24 },
  ],
];
const LENS: readonly PropPart[] = [
  [
    'cyl',
    [0.55, 0.4, 0.4],
    STATE_COLOR,
    [0, 0.8, 0.5],
    { ...LACK, rot: [Math.PI / 2], emissive: 0.8 },
  ],
];
const RING: readonly PropPart[] = [
  ['ring', [1.15, 0.36], SLOT_COLOR, [0, 0.2, 0], LACK],
  ['ball', [0.42], '#ffd43b', [0, 0.52, 0.62], LACK],
  ['cyl', [0.05, 0.2, 0.22], '#ff9a3c', [0, 0.5, 0.88], { ...LACK, rot: [Math.PI / 2] }],
];
const WAVE: readonly PropPart[] = [
  ['ring', [1.7, 0.08], '#ffffff', [0, 0.1, 0], { ...MATT, emissive: 0.4 }],
];

type Float = Record<'ring' | 'wave', TransformNode>;

class Leuchtturmwaerter extends SoloMinigame<LightLogic, LightEvent> {
  private readonly floats = new Map<Slot, Float>();
  private light: TransformNode | null = null;
  private lens: TransformNode | null = null;

  constructor() {
    super(INFO, 'leuchtturm', LightLogic, LightBot);
  }

  protected async build(stage: MinigameStage, logic: LightLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', BAY, { zoom: 0.94, targetY: 0.2 });
    await buildArena(stage, BAY, { ort: 'teich', kulisse: true });
    buildProp(stage, 'bucht', SEA, 0);
    buildProp(stage, 'leuchtturm', LIGHTHOUSE, 0, { compact: true });
    this.light = buildProp(stage, 'lichtstrahl', LIGHT, 0);
    this.lens = buildProp(stage, 'lampe', LENS, 0, { y: TOWER, stateColor: '#ffe14d' });
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      const solo = logic.isSolo(slot);
      await stage.pace();
      if (!solo) {
        this.floats.set(slot, {
          ring: buildProp(stage, 'schwimmring', RING, slot, { slotColor }),
          wave: buildProp(stage, 'welle', WAVE, slot),
        });
      }
      const figure = await SlotFigure.create(stage, player, { badgeHeight: solo ? 1.9 : 1.7 });
      figure.root.scaling.scaleInPlace(solo ? 0.8 : DUCK);
      this.figures.set(slot, figure);
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: LightLogic) {
    return input.type === 'move' ? logic.setStick(slot, input.x, input.y) : null;
  }

  protected override status(slot: Slot, logic: LightLogic) {
    const duck = logic.duck(slot);
    if (!duck) {
      if (!logic.isOn) return 'Lampe ist aus';
      return logic.isFlickering ? 'Lampe flackert' : undefined;
    }
    if (logic.isSwept(duck)) return 'treibt zurück';
    return duck.lit ? 'im Licht!' : undefined;
  }

  protected onEvent(event: LightEvent, fx: Sdk.MinigameFx): void {
    switch (event.type) {
      case 'off': {
        fx.sound('pop', { pitch: 0.5 });
        return;
      }
      case 'on': {
        fx.sound('pop', { pitch: 1.4 });
        return;
      }
      case 'flicker': {
        fx.sound('buzz', { volume: 0.35, pitch: 1.4 });
        return;
      }
      case 'caught': {
        fx.sound('hit', { pitch: 1.2 });
        fx.burst('splash', { x: event.who.x, y: 0.5, z: event.who.z }, '#fff0a0');
        return;
      }
      case 'home': {
        fx.sound('score');
        fx.burst('confetti', { x: 0, y: 1.4, z: 0 });
      }
    }
  }

  protected sync(dt: number, logic: LightLogic): void {
    const now = logic.clock.time;
    const heading = Math.atan2(Math.cos(logic.angle), Math.sin(logic.angle));
    const blink = logic.isFlickering && Math.floor(now * 12) % 2 === 0;
    this.light?.setEnabled(logic.isOn && !blink && !this.over);
    this.lens?.setEnabled(logic.isOn && !blink);
    for (const node of [this.light, this.lens]) if (node) node.rotation.y = heading;
    const keeper = this.figures.get(logic.solo);
    keeper?.place(0, 0, this.over ? Math.PI : heading, TOWER);
    keeper?.show({ stunned: false, moving: false }, dt, this.over);
    for (const duck of logic.ducks) this.syncDuck(duck, dt, logic);
  }

  private syncDuck(duck: Duck, dt: number, logic: LightLogic): void {
    const { slot, x, z } = duck;
    const now = logic.clock.time;
    const swept = logic.isSwept(duck) && !this.over;
    const bob = Math.sin(now * 3 + slot) * 0.05;
    const heading = this.over ? Math.PI : swept ? now * 9 : duck.heading;
    const figure = this.figures.get(slot);
    figure?.place(x, z, heading, bob - 0.25);
    const paddles = isMoving(duck) && !swept;
    figure?.show({ stunned: swept, moving: paddles }, dt, this.over);
    const float = this.floats.get(slot);
    if (!float) return;
    float.ring.position.set(x, bob, z);
    float.ring.rotation.y = heading;
    float.wave.setEnabled(paddles && !this.over);
    float.wave.position.set(x, 0, z);
    float.wave.scaling.setAll(0.8 + ((now * 1.6) % 1) * 0.7);
  }
}

export const leuchtturmwaerter: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Leuchtturmwaerter(),
};
