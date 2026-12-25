/**
 * Kissen-Fußball (MG-177) – Ansicht: Spielzimmer mit fester Kamera, zwei Tore, davor die farbigen
 * Torräume. Das Kissen wird mit jeder verlorenen Feder flacher.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, isMoving } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildEmblem,
  buildProp,
  createCamera,
  type MinigameStage,
  PairMinigame,
  type PropPart,
  sideColor,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { PillowBot } from './bot.ts';
import { KISSEN_FUSSBALL_INFO as INFO } from './info.ts';
import { PILLOW_RULES as R, PillowLogic, type PillowEvent } from './logic.ts';

const ROOM = arenaLayout({ form: 'eckig', halfX: R.halfX, halfZ: R.halfZ });
const MATT = { finish: 'matt', detail: 20 } as const;
const LACK = { finish: 'lack', detail: 20 } as const;

const PILLOW: readonly PropPart[] = [
  ['ball', [1.7, 0.85, 1.3], '#ffffff', [0, 0, 0], MATT],
  ['ball', [1.3, 0.6, 1.55], '#fdf3e3', [0, 0, 0], MATT],
  ...[-1, 1].flatMap((x) =>
    [-1, 1].map((z): PropPart => {
      return ['ball', [0.36, 0.26, 0.36], '#ff9fc4', [x * 0.72, 0, z * 0.56], MATT];
    }),
  ),
  ['box', [0.16, 0.87, 0.5], '#ff9fc4', [0, 0, 0], MATT],
  ['box', [0.6, 0.86, 0.14], '#4dabf7', [0, 0.01, 0], MATT],
];
/** Tor, das Netz nach außen (+x), davor der Torraum. */
const goal = (color: string): readonly PropPart[] => [
  ['box', [R.boxX, 0.03, R.boxZ * 2], color, [-R.boxX / 2, 0.03, 0], { ...MATT, alpha: 0.45 }],
  ['cyl', [0.2, 0.2, 1.7], '#ffffff', [0, 0.85, R.goalHalf], LACK],
  ['cyl', [0.2, 0.2, 1.7], '#ffffff', [0, 0.85, -R.goalHalf], LACK],
  ['cyl', [0.2, 0.2, R.goalHalf * 2], '#ffffff', [0, 1.7, 0], { ...LACK, rot: [Math.PI / 2] }],
  ['box', [0.1, 1.6, R.goalHalf * 2], color, [0.7, 0.8, 0], { ...MATT, alpha: 0.55 }],
];
const LINE: readonly PropPart[] = [
  ['box', [0.12, 0.03, R.halfZ * 2], '#ffffff', [0, 0.03, 0], { emissive: 0.3 }],
  ['ring', [2.6, 0.08], '#ffffff', [0, 0.02, 0], { emissive: 0.3, detail: 36 }],
];
const SHADOW: readonly PropPart[] = [
  ['disc', [1.7], '#2b3142', [0, 0, 0], { alpha: 0.3, detail: 24 }],
];

class KissenFussball extends PairMinigame<PillowLogic, PillowEvent> {
  private pillow: TransformNode | null = null;
  private shadow: TransformNode | null = null;
  private kickedAt = -9;
  private puffAt = 0;

  constructor() {
    super(INFO, 'kissen', PillowLogic, PillowBot);
  }

  protected async build(stage: MinigameStage, logic: PillowLogic) {
    createCamera(stage, 'fest', ROOM, {
      position: { x: 0, y: 11.4, z: -10.8 },
      target: { x: 0, y: 0.2, z: 1.1 },
    });
    await buildArena(stage, ROOM, { ort: 'spielzimmer', kulisse: true });
    buildProp(stage, 'mittellinie', LINE, 0, { compact: true });
    for (const side of [0, 1] as const) {
      const out = side === 0 ? -1 : 1;
      const at = { x: out * R.halfX, turn: side === 0 ? Math.PI : 0 };
      buildProp(stage, 'tor', goal(sideColor(side)), side, { ...at, compact: true });
      buildEmblem(stage, side, { x: out * (R.halfX - 1), y: 0.06, z: 0, scale: 0.75 });
    }
    this.shadow = buildProp(stage, 'schatten', SHADOW, 0);
    this.pillow = buildProp(stage, 'riesenkissen', PILLOW, 0, { compact: true });
    await this.addFigures(stage, logic, { ringRadius: 0.5 });
  }

  protected input(slot: Slot, input: MinigameInput, logic: PillowLogic) {
    if (input.type === 'move') return logic.setStick(slot, input.x, input.y);
    if (input.type === 'pick' || input.button !== 'a') return null;
    return input.type === 'press' ? logic.press(slot) : logic.release(slot);
  }

  protected override status(slot: Slot, logic: PillowLogic) {
    if (logic.pillow.keeper !== slot) return undefined;
    return logic.pillow.feathers < 0.3 ? 'fast leer!' : 'hält fest';
  }

  protected onEvent(event: PillowEvent, fx: Sdk.MinigameFx, logic: PillowLogic): void {
    const { x, z } = logic.pillow;
    switch (event.type) {
      case 'miss': {
        fx.sound('whoosh', { volume: 0.25 });
        return;
      }
      case 'kick':
      case 'toss': {
        this.kickedAt = logic.clock.time;
        fx.sound('hit', { pitch: 0.7 });
        fx.burst('dust', { x, y: 0.7, z }, '#ffffff');
        return;
      }
      case 'save': {
        fx.sound('pop', { pitch: 0.7 });
        fx.burst('stars', { x, y: 1.2, z });
        return;
      }
      case 'wall': {
        fx.sound('bump', { volume: 0.4 });
        return;
      }
      case 'burst': {
        fx.sound('fall');
        fx.burst('smoke', { ...event.at, y: 0.8 }, '#ffffff');
        fx.burst('confetti', { ...event.at, y: 1 }, '#ffffff');
        fx.shake(0.2);
        return;
      }
      case 'goal': {
        fx.sound('score');
        fx.sound('cheer', { volume: 0.6 });
        fx.burst('confetti', { ...event.at, y: 1.2 }, sideColor(event.side));
        fx.shake(0.25);
        return;
      }
      case 'kickoff': {
        fx.sound('go', { volume: 0.4 });
      }
    }
  }

  protected sync(dt: number, logic: PillowLogic): void {
    const now = logic.clock.time;
    const { feathers, keeper, spin, x, z } = logic.pillow;
    const held = keeper !== null;
    // Gelegentlich fliegt eine Feder davon, solange jemand das Kissen drückt.
    if (held && now > this.puffAt && !this.over) {
      this.puffAt = now + 0.22;
      this.ctx?.fx.burst('dust', { x, y: 1.3, z }, '#ffffff');
    }
    const hop = Math.max(0, 0.45 - (now - this.kickedAt)) * 1.6;
    const plump = 0.45 + feathers * 0.55;
    this.pillow?.setEnabled(!logic.resting || feathers > 0);
    this.pillow?.position.set(x, held ? 1.45 : 0.2 + plump * 0.35 + hop, z);
    this.pillow?.rotation.set(0, spin * 0.35, held ? 0.3 : 0);
    this.pillow?.scaling.set(1, plump, 1);
    this.shadow?.position.set(x, 0.05, z);
    for (const who of logic.kickers) {
      const dashing = now - who.kickAt < 0.25;
      this.pose(who.slot, who, { stunned: false, dashing, moving: isMoving(who) }, dt);
    }
  }
}

export const kissenFussball: Sdk.MinigameModule = {
  info: INFO,
  create: () => new KissenFussball(),
};
