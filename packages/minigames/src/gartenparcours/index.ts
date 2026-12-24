/**
 * Gartenparcours (MG-088) – Ansicht: fest über dem ganzen Rundkurs um den Teich. Schlauch, Hecke
 * und Beet liegen immer an derselben Stelle, die Rechen wandern.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, isHopping, isMoving, isStunned, polar } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  goalLine,
  KitMinigame,
  type MinigameStage,
  type NodePool,
  type PropPart,
  propPool,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { ParcoursBot } from './bot.ts';
import { GARTENPARCOURS_INFO as INFO } from './info.ts';
import { GARTEN_RULES as R, GartenLogic, type GartenEvent, type Runner } from './logic.ts';

const LAWN = arenaLayout({ form: 'rund', radius: R.outer + 0.5 });
const WIDTH = R.outer - R.inner + 0.8;
const MIDDLE = (R.outer + R.inner) / 2;
const MATT = { finish: 'matt', detail: 12 } as const;
const LACK = { finish: 'lack', detail: 14 } as const;
const WATER = { finish: 'glanz', detail: 40 } as const;
const ACROSS = [0, 0, Math.PI / 2];

const POND: readonly PropPart[] = [
  ['cyl', [R.inner * 2 - 1.2, R.inner * 2 - 0.9, 0.2], '#b9c0c8', [0, 0.05, 0], MATT],
  ['cyl', [R.inner * 2 - 1.8, R.inner * 2 - 1.8, 0.1], '#49aee8', [0, 0.13, 0], WATER],
  ['ball', [0.9, 0.7, 1.2], '#ffd43b', [0.8, 0.45, -0.4], LACK],
  ['ball', [0.6], '#ffd43b', [0.8, 0.95, 0], LACK],
  ['disc', [1.2], '#4fae3d', [-1.3, 0.2, 0.7], { detail: 16 }],
];
/** Pfeile auf dem Rasen: Hier geht es lang. */
const SIGN: readonly PropPart[] = [
  [
    'cyl',
    [0, 1.1, 1],
    '#ffffff',
    [0, 0.04, 0],
    { detail: 3, rot: [Math.PI / 2], scale: [0.6, 1.5, 0.05] },
  ],
];
const HOSE: readonly PropPart[] = [
  ['cyl', [0.24, 0.24, WIDTH], '#2f9e4e', [0, 0.16, 0], { ...LACK, rot: ACROSS }],
  ['cyl', [0.28, 0.28, 0.4], '#ffd43b', [WIDTH / 2, 0.18, 0], { ...LACK, rot: ACROSS }],
];
const HEDGE: readonly PropPart[] = Array.from({ length: 5 }, (_, n): PropPart => {
  const at = [(n - 2) * (WIDTH / 5), 0.38, 0];
  return ['ball', [WIDTH / 4, 0.95, 0.75], n % 2 ? '#2f8f3e' : '#3da64c', at, MATT];
});
const MUD: readonly PropPart[] = [
  ['box', [WIDTH, 0.06, 1.05], '#6b4a2b', [0, 0.03, 0], { finish: 'glanz' }],
  ['ball', [0.5, 0.45, 0.5], '#8bd46a', [-0.9, 0.15, 0.1], MATT],
  ['ball', [0.5, 0.45, 0.5], '#8bd46a', [0.9, 0.15, -0.1], MATT],
];
const RAKE: readonly PropPart[] = [
  ['cyl', [0.09, 0.09, 1.5], '#d9a566', [0, 0.1, 0.75], { ...MATT, rot: [Math.PI / 2] }],
  ['box', [0.9, 0.1, 0.12], '#e0233d', [0, 0.1, 0], LACK],
  ...[-0.36, -0.12, 0.12, 0.36].map((x): PropPart => {
    return ['cyl', [0.02, 0.08, 0.3], '#ff5a3c', [x, 0.24, 0], LACK];
  }),
];

class Gartenparcours extends KitMinigame<GartenLogic, GartenEvent> {
  private rakes: NodePool<TransformNode> | null = null;

  constructor() {
    super(INFO, 'parcours', GartenLogic, ParcoursBot);
  }

  protected async build(stage: MinigameStage, _logic: GartenLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', LAWN, {
      position: { x: 0, y: 17.5, z: -15 },
      target: { x: 0, y: 0, z: -0.6 },
    });
    await buildArena(stage, LAWN, { ort: 'garten', kulisse: true });
    buildProp(stage, 'gartenteich', POND, 0);
    const across = (role: string, parts: readonly PropPart[], key: number, angle: number) => {
      buildProp(stage, role, parts, key, { ...polar(angle, MIDDLE), turn: -angle });
    };
    across('startlinie', goalLine(WIDTH - 0.6), 0, 0);
    across('gartenschlauch', HOSE, 0, R.hose.angle);
    across('hecke', HEDGE, 0, R.hedge.angle);
    for (const [n, part] of [0.17, 0.5, 0.83].entries()) {
      across('beet', MUD, n, R.mud.from + (R.mud.to - R.mud.from) * part);
    }
    for (const [n, angle] of [1.6, 3.4, 5.4].entries()) across('wegpfeil', SIGN, n, angle);
    this.rakes = await propPool(stage, 'rechen', RAKE, R.rake.max);
    for (const player of ctx.players) {
      await stage.pace();
      const figure = await SlotFigure.create(stage, player, { ringRadius: 0.5 });
      this.figures.set(player.slot, figure);
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: GartenLogic): null {
    if (input.type === 'move') logic.steer(slot, input.x, input.y);
    else if (input.type === 'press' && input.button === 'a' && logic.hop(slot)) {
      this.ctx?.fx.sound('whoosh', { volume: 0.25, pitch: 1.5 });
    }
    return null;
  }

  protected override status(slot: Slot, logic: GartenLogic) {
    const me = logic.runner(slot);
    if (!me) return undefined;
    if (isStunned(me, logic.clock.time)) return 'Autsch!';
    if (logic.inMud(me) && !isHopping(me.hop, logic.clock.time)) return 'steckt im Beet';
    return `Runde ${String(Math.min(R.laps, Math.max(0, Math.floor(me.distance / R.lapM)) + 1))}`;
  }

  protected onEvent(event: GartenEvent, fx: Sdk.MinigameFx, logic: GartenLogic): void {
    const me = logic.runner(event.slot);
    const at = { x: me?.x ?? 0, y: 1, z: me?.z ?? 0 };
    switch (event.type) {
      case 'trip':
        fx.sound('bump', { volume: 0.6 });
        fx.burst('dust', at);
        return;
      case 'bonk':
        fx.sound('bump', { volume: 0.7, pitch: 0.7 });
        fx.burst('dust', at);
        return;
      case 'rake':
        fx.sound('hit');
        fx.burst('stars', { ...at, y: 1.6 });
        fx.shake(0.08);
        return;
      case 'lap':
        fx.sound('score', { volume: 0.6 });
        return;
      case 'finish':
        fx.sound('cheer');
        fx.burst('confetti', { ...at, y: 2 });
    }
  }

  protected sync(dt: number, logic: GartenLogic): void {
    const now = logic.clock.time;
    for (const rake of logic.rakes) {
      const node = this.rakes?.acquire(rake.id);
      if (!node) continue;
      const live = now >= rake.liveAt;
      node.setEnabled(live);
      node.position.set(rake.x, 0, rake.z);
      node.rotation.y = rake.id * 1.3 + Math.floor(rake.liveAt);
      // Ein neu gelandeter Rechen wippt kurz, damit man ihn sieht.
      const fresh = Math.max(0, 1 - (now - rake.liveAt) * 2);
      node.rotation.x = rake.liveAt > 0 ? -fresh * Math.abs(Math.sin(now * 14)) * 0.5 : 0;
    }
    for (const runner of logic.runners) this.syncOne(runner, logic, dt);
  }

  private syncOne(runner: Runner, logic: GartenLogic, dt: number): void {
    const figure = this.figures.get(runner.slot);
    if (!figure) return;
    const now = logic.clock.time;
    const hopping = isHopping(runner.hop, now);
    const sunk = logic.inMud(runner) && !hopping ? -0.25 : 0;
    figure.place(runner.x, runner.z, runner.heading, logic.heightOf(runner) + sunk);
    figure.show(
      { stunned: isStunned(runner, now), dashing: hopping, moving: isMoving(runner) },
      dt,
      this.over,
    );
  }
}

export const gartenparcours: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Gartenparcours(),
};
