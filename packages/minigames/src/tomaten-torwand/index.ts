/**
 * Tomaten-Torwand (MG-066) – Ansicht: eine Torwand mit sechs Gesichtern. Lippen zittern, reißen
 * auf, kauen mit dicken Backen. Goldene Lippen zählen mehr. Wer Pech hat, trägt die Tomate.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, flightShare, throwArc } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildCrosshair,
  buildProp,
  createCamera,
  KitMinigame,
  type MinigameStage,
  type NodePool,
  type PropPart,
  propPool,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { TorwandBot } from './bot.ts';
import { TOMATEN_TORWAND_INFO as INFO } from './info.ts';
import {
  TORWAND_RULES as R,
  TorwandLogic,
  type Mouth,
  type Shooter,
  type TorwandEvent,
} from './logic.ts';

const FLOOR = arenaLayout({ form: 'eckig', halfX: 6.6, halfZ: 3 });
const WALL_Z = 1.6;
const LINE_Z = -2.6;
const TOMATO = '#ff4b3a';
const MATT = { finish: 'matt', detail: 14 } as const;
const LACK = { finish: 'lack', detail: 20 } as const;
const UP = Math.PI / 2;

const mouthAt = (id: number) => ({
  x: ((id % R.cols) - 1) * 4,
  y: 3.1 + Math.floor(id / R.cols) * 3,
});

const WALL: readonly PropPart[] = [
  ['box', [12.8, 6.9, 0.4], '#5fb8e8', [0, 4.7, WALL_Z + 0.35], LACK],
  ['box', [13.4, 0.4, 0.7], '#ffffff', [0, 8.2, WALL_Z + 0.3], LACK],
  ['box', [0.4, 8.2, 0.7], '#ffffff', [-6.5, 4.1, WALL_Z + 0.3], LACK],
  ['box', [0.4, 8.2, 0.7], '#ffffff', [6.5, 4.1, WALL_Z + 0.3], LACK],
];
const FACE: readonly PropPart[] = [
  ['ball', [3, 2.75, 0.5], '#ffd9a8', [0, 0.25, 0.15], LACK],
  ['ball', [0.5, 0.56, 0.24], '#ffffff', [-0.55, 0.95, -0.1], LACK],
  ['ball', [0.5, 0.56, 0.24], '#ffffff', [0.55, 0.95, -0.1], LACK],
  ['ball', [0.24], '#2b2426', [-0.5, 0.92, -0.2], LACK],
  ['ball', [0.24], '#2b2426', [0.5, 0.92, -0.2], LACK],
];
const CHEEKS: readonly PropPart[] = [
  ['ball', [0.95, 0.85, 0.7], '#ff9e8a', [-1.05, -0.2, -0.1], LACK],
  ['ball', [0.95, 0.85, 0.7], '#ff9e8a', [1.05, -0.2, -0.1], LACK],
];
const lips = (color: string): readonly PropPart[] => [
  ['ring', [1.5, 0.34], color, [0, 0, -0.18], { ...LACK, rot: [UP], emissive: 0.25 }],
];
const THROAT: readonly PropPart[] = [
  ['cyl', [1.4, 1.4, 0.1], '#5a1420', [0, 0, -0.12], { ...LACK, rot: [UP] }],
  ['ball', [0.8, 0.5, 0.1], '#ff7a90', [0, -0.35, -0.17], LACK],
];
const FRUIT: readonly PropPart[] = [
  ['ball', [0.52, 0.46, 0.52], TOMATO, [0, 0, 0], { ...LACK, emissive: 0.2 }],
  ['ball', [0.26, 0.1, 0.26], '#3f9d3a', [0, 0.23, 0], MATT],
];
const SPLAT: readonly PropPart[] = [
  ['ball', [0.95, 0.8, 0.3], TOMATO, [0, 0, 0], { ...LACK, emissive: 0.2 }],
  ['ball', [0.4, 0.55, 0.24], TOMATO, [0.4, -0.35, 0], { ...LACK, emissive: 0.2 }],
  ['ball', [0.35, 0.45, 0.24], TOMATO, [-0.42, -0.25, 0], { ...LACK, emissive: 0.2 }],
];

type Face = Record<'mouth' | 'plain' | 'gold' | 'cheeks', TransformNode>;

class TomatenTorwand extends KitMinigame<TorwandLogic, TorwandEvent> {
  private faces: Face[] = [];
  private readonly aims = new Map<Slot, TransformNode>();
  private readonly splats = new Map<Slot, TransformNode>();
  private tomatoes: NodePool<TransformNode> | null = null;

  constructor() {
    super(INFO, 'torwand', TorwandLogic, TorwandBot);
  }

  protected async build(stage: MinigameStage, logic: TorwandLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', FLOOR, {
      position: { x: 0, y: 6, z: -14.6 },
      target: { x: 0, y: 4, z: 0 },
    });
    await buildArena(stage, FLOOR, { ort: 'kueche', kulisse: true });
    buildProp(stage, 'torwand', WALL, 0);
    for (const { id } of logic.mouths) {
      await stage.pace();
      buildProp(stage, 'gesicht', FACE, id, { ...mouthAt(id), z: WALL_Z });
      const mouth = buildProp(stage, 'mund', THROAT, id, { ...mouthAt(id), z: WALL_Z - 0.1 });
      this.faces.push({
        mouth,
        plain: buildProp(stage, 'lippen', lips('#e0405a'), id, { parent: mouth }),
        gold: buildProp(stage, 'goldlippen', lips('#ffd43b'), id, { parent: mouth, hidden: true }),
        cheeks: buildProp(stage, 'backen', CHEEKS, id, {
          ...{ ...mouthAt(id), z: WALL_Z, hidden: true },
        }),
      });
    }
    this.tomatoes = await propPool(stage, 'tomate', FRUIT, ctx.players.length + 2);
    for (const player of ctx.players) {
      const { slot } = player;
      this.aims.set(slot, buildCrosshair(stage, player, { size: 1.5, scale: 1.25 }));
      this.splats.set(slot, buildProp(stage, 'tomatenfleck', SPLAT, slot, { hidden: true }));
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: TorwandLogic) {
    if (input.type === 'move') return logic.setStick(slot, input.x, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.throwTomato(slot) : null;
  }

  protected override status(slot: Slot, logic: TorwandLogic) {
    const who = logic.shooter(slot);
    return who && logic.clock.time < who.splatUntil ? 'Tomate im Auge' : undefined;
  }

  protected onEvent({ mouth, slot, type }: TorwandEvent, fx: Sdk.MinigameFx, logic: TorwandLogic) {
    const at = { ...mouthAt(mouth), z: WALL_Z - 0.8 };
    switch (type) {
      case 'move': {
        fx.sound('tick', { volume: 0.12, pitch: 1.4 });
        return;
      }
      case 'throw': {
        fx.sound('whoosh', { volume: 0.35, pitch: 1.2 });
        return;
      }
      case 'wide':
      case 'half': {
        const gold = type === 'wide' && logic.mouths[mouth]?.gold === true;
        fx.sound('coin', { volume: type === 'wide' ? 0.6 : 0.3, pitch: gold ? 1.5 : 1.1 });
        fx.burst(gold ? 'confetti' : 'sparkle', at, this.figures.get(slot)?.player.color);
        return;
      }
      case 'spat': {
        const x = this.figures.get(slot)?.root.position.x ?? 0;
        fx.sound('splash', { volume: 0.6, pitch: 0.8 });
        fx.burst('splash', { x, y: 1.4, z: LINE_Z }, TOMATO);
        return;
      }
      case 'late': {
        fx.sound('bump', { volume: 0.3 });
        fx.burst('dust', at, TOMATO);
      }
    }
  }

  protected sync(dt: number, logic: TorwandLogic): void {
    const now = logic.clock.time;
    for (const mouth of logic.mouths) this.syncMouth(mouth, now, logic);
    const live = new Set<number>();
    for (const flight of logic.flights.list) {
      live.add(flight.id);
      const x = this.figures.get(flight.slot)?.root.position.x ?? 0;
      const to = { ...mouthAt(flight.mouth), z: WALL_Z - 0.3 };
      const at = throwArc({ x, y: 1.4, z: LINE_Z }, to, flightShare(flight, now), 0.9);
      this.tomatoes?.acquire(flight.id).position.set(at.x, at.y, at.z);
    }
    this.tomatoes?.retain(live);
    for (const [index, who] of logic.shooters.entries()) {
      this.syncShooter(who, ((index + 0.5) / logic.shooters.length - 0.5) * 11, now, dt);
    }
  }

  private syncMouth(mouth: Mouth, now: number, logic: TorwandLogic): void {
    const face = this.faces[mouth.id];
    if (!face) return;
    const { x, y } = mouthAt(mouth.id);
    const chews = logic.isChewing(mouth);
    const open = chews ? 0 : logic.opening(mouth);
    const twitch = logic.isTwitching(mouth) ? 1 : 0;
    const wobble = chews ? Math.sin(now * 18) * 0.1 : Math.sin(now * 40) * 0.09 * twitch;
    face.mouth.position.set(x + wobble, y - 0.35, WALL_Z - 0.1);
    face.mouth.scaling.set(1 - open * 0.08 + wobble, 0.16 + open * 0.9 + twitch * 0.06, 1);
    // Gold zeigt sich schon beim Zucken.
    const gold = mouth.gold && !chews && (twitch > 0 || open > 0);
    face.gold.setEnabled(gold);
    face.plain.setEnabled(!gold);
    face.cheeks.setEnabled(chews);
    face.cheeks.scaling.setAll(1 + Math.sin(now * 18) * 0.12);
  }

  private syncShooter(who: Shooter, x: number, now: number, dt: number): void {
    const { mouth, slot, splatUntil, readyAt } = who;
    const at = mouthAt(mouth);
    const aim = this.aims.get(slot);
    const splat = this.splats.get(slot);
    const dirty = now < splatUntil && !this.over;
    aim?.setEnabled(!this.over);
    aim?.position.set(at.x, at.y - 0.35, WALL_Z - 1.1);
    splat?.setEnabled(dirty);
    splat?.position.set(x, 1.15, LINE_Z - 0.5);
    const throwing = !dirty && readyAt - now > R.restS - 0.2;
    const figure = this.figures.get(slot);
    // Mit Tomate im Gesicht dreht man sich zum Publikum.
    figure?.place(x, LINE_Z, dirty || this.over ? Math.PI : 0);
    figure?.show({ stunned: dirty, moving: false, dashing: throwing }, dt, this.over);
  }
}

export const tomatenTorwand: Sdk.MinigameModule = {
  info: INFO,
  create: () => new TomatenTorwand(),
};
