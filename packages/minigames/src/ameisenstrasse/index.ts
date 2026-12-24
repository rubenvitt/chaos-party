/**
 * Ameisenstraße (MG-085) – Ansicht: von oben auf ein Stück Wiese mit zwei runden Ameisenwegen.
 * Jeder hat Fähnchen in seiner Farbe, das übernächste steht schon klein da. Vor dem Umdrehen
 * leuchtet der Weg.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, headingOf, polar } from '@chaos-party/minigame-kit';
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
import { AmeisenBot } from './bot.ts';
import { AMEISENSTRASSE_INFO as INFO } from './info.ts';
import { AMEISEN_RULES as R, AmeisenLogic, type AmeisenEvent, type Walker } from './logic.ts';

const MEADOW = arenaLayout({ form: 'rund', radius: R.radius });
const MATT = { finish: 'matt', detail: 12 } as const;
const LACK = { finish: 'lack', detail: 12 } as const;

/** Ameise, läuft nach +z; mit Beere trägt sie die auf dem Kopf. */
function ant(berry: boolean): readonly PropPart[] {
  const color = berry ? '#8a2f2f' : '#4a3226';
  return [
    ['ball', [0.72, 0.6, 0.95], color, [0, 0.38, -0.55], LACK],
    ['ball', [0.55, 0.5, 0.95], color, [0, 0.4, 0.3], LACK],
    ['box', [1.4, 0.07, 0.09], color, [0, 0.2, 0.2], LACK],
    ['box', [1.5, 0.07, 0.09], color, [0, 0.2, -0.08], LACK],
    ...(berry
      ? ([['ball', [0.85], '#ff3b5c', [0, 0.95, 0.75], { ...LACK, emissive: 0.25 }]] as const)
      : []),
  ];
}
function road(radius: number, color: string, glow: number): readonly PropPart[] {
  const look = { emissive: glow, detail: 48, scale: [1, 0.05, 1] };
  return [['ring', [radius * 2, 1.3], color, [0, 0.03, 0], look]];
}
const NEST: readonly PropPart[] = [
  ['cyl', [0.9, 2.6, 0.5], '#b07a45', [0, 0.25, 0], MATT],
  ['disc', [0.8], '#2b1a10', [0, 0.52, 0], { detail: 18 }],
];
const FLAG: readonly PropPart[] = [
  ['cyl', [0.09, 0.09, 1.7], '#ffffff', [0, 0.85, 0], LACK],
  ['box', [0.95, 0.6, 0.06], SLOT_COLOR, [0.5, 1.4, 0], { emissive: 0.35 }],
  ['disc', [1.5], SLOT_COLOR, [0, 0.09, 0], { alpha: 0.55, emissive: 0.3, detail: 24 }],
];

class Ameisenstrasse extends KitMinigame<AmeisenLogic, AmeisenEvent> {
  private ants: TransformNode[] = [];
  private glows: TransformNode[] = [];
  private readonly flags = new Map<Slot, { now: TransformNode; next: TransformNode }>();

  constructor() {
    super(INFO, 'ameisen', AmeisenLogic, AmeisenBot);
  }

  protected async build(stage: MinigameStage, logic: AmeisenLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'draufsicht', MEADOW, { zoom: 0.82 });
    await buildArena(stage, MEADOW, { ort: 'garten', kulisse: true });
    for (const [index, { radius }] of R.roads.entries()) {
      buildProp(stage, 'ameisenweg', road(radius, '#c9a06a', 0.05), index);
      const glow = road(radius, '#ffd43b', 0.7);
      const key = `${String(index)}w`;
      this.glows.push(buildProp(stage, 'ameisenweg', glow, key, { y: 0.03, hidden: true }));
    }
    buildProp(stage, 'ameisenbau', NEST, 0);
    for (const { berry, id } of logic.ants) {
      await stage.pace();
      this.ants.push(buildProp(stage, 'ameise', ant(berry), id));
    }
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      await stage.pace();
      this.flags.set(slot, {
        now: buildProp(stage, 'faehnchen', FLAG, slot, { slotColor }),
        next: buildProp(stage, 'faehnchen', FLAG, `${String(slot)}n`, { slotColor, scale: 0.45 }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player, { ringRadius: 0.55 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: AmeisenLogic): null {
    if (input.type === 'move') logic.steer(slot, input.x, input.y);
    return null;
  }

  protected override status(slot: Slot, logic: AmeisenLogic) {
    const me = logic.walker(slot);
    if (!me) return undefined;
    if (logic.clock.time < me.nestUntil) return 'im Ameisenbau';
    if (me.ant) return me.ant.homing ? 'ab in den Bau!' : 'reitet';
    return undefined;
  }

  protected onEvent(event: AmeisenEvent, fx: Sdk.MinigameFx, logic: AmeisenLogic): void {
    if ('road' in event) {
      fx.sound(event.type === 'warn' ? 'tick' : 'whoosh', { volume: 0.5 });
      return;
    }
    const me = logic.walker(event.slot);
    const at = { x: me?.x ?? 0, y: 0.8, z: me?.z ?? 0 };
    switch (event.type) {
      case 'flag':
        fx.sound('score', { volume: 0.7 });
        fx.burst('sparkle', { ...event.at, y: 1 });
        return;
      case 'mount':
        fx.sound('pop', { volume: 0.4 });
        return;
      case 'off':
        fx.sound('tick', { volume: 0.4 });
        return;
      case 'berry':
        fx.sound('buzz', { volume: 0.5 });
        return;
      case 'nest':
        fx.sound('bump', { volume: 0.6 });
        fx.burst('dust', at);
        return;
      case 'finish':
        fx.sound('cheer');
        fx.burst('confetti', { ...at, y: 2 });
    }
  }

  protected sync(dt: number, logic: AmeisenLogic): void {
    const now = logic.clock.time;
    for (const [index, { warned }] of logic.roads.entries()) {
      this.glows[index]?.setEnabled(warned && Math.floor(now * 6) % 2 === 0 && !this.over);
    }
    for (const one of logic.ants) {
      const node = this.ants[one.id];
      const { x, z } = polar(one.angle, one.radius);
      const dir = logic.dirOf(one);
      node?.position.set(x, Math.abs(Math.sin(now * 12 + one.id)) * 0.06, z);
      if (node) node.rotation.y = headingOf(dir.x, dir.z);
    }
    for (const walker of logic.walkers) this.syncOne(walker, logic, dt);
  }

  private syncOne(walker: Walker, logic: AmeisenLogic, dt: number): void {
    const { slot, x, z } = walker;
    const figure = this.figures.get(slot);
    const flags = this.flags.get(slot);
    if (!figure || !flags) return;
    const nested = logic.clock.time < walker.nestUntil && !this.over;
    const { stick } = walker;
    const moving = !walker.ant && Math.hypot(stick.x, stick.y) > 0.2;
    figure.place(x, z, walker.heading, walker.ant ? 0.62 : nested ? -0.5 : 0.03);
    figure.show({ stunned: nested, moving }, dt, this.over);
    for (const [node, flag] of [
      [flags.now, logic.flagFor(walker)],
      [flags.next, logic.flagFor(walker, 1)],
    ] as const) {
      node.setEnabled(flag !== null && !this.over);
      if (flag) node.position.set(flag.x, 0.03, flag.z);
    }
  }
}

export const ameisenstrasse: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Ameisenstrasse(),
};
