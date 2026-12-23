/**
 * Pilzpflücker (MG-003) – Ansicht: Mooslichtung von oben, ohne Bande und Grundplatte. Pilze wachsen sichtbar in drei
 * Stufen, reife wackeln. Fliegenpilze sind das Requisit `fliegenpilz`; ihre Lunte ist ein
 * wachsender Warnkreis, danach steht dort eine Sporenwolke.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, walkerFigureState } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  NodePool,
  SlotFigure,
  buildParts,
  buildProp,
  createCamera,
  placeProp,
  type MinigameStage,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { PilzBot } from './bot.ts';
import { PILZPFLUECKER_INFO as INFO } from './info.ts';
import { PILZ_RULES as R, PilzLogic, type Mushroom, type PilzEvent } from './logic.ts';

const ARENA = arenaLayout({ form: 'eckig', halfX: R.halfX + 0.4, halfZ: R.halfZ + 0.4 });
const SPORE = '#b98be0';
const MATT = { finish: 'matt', detail: 14 } as const;

/** Steinpilz in voller Größe (Stufe 3): Hut 1 m breit. */
const SHROOM: readonly PropPart[] = [
  ['cyl', [0.32, 0.42, 0.55], '#fff1d6', [0, 0.27, 0], MATT],
  ['ball', [1, 0.6, 1], '#a8602c', [0, 0.6, 0], MATT],
  ['ball', [0.7, 0.25, 0.7], '#c98148', [0, 0.82, 0], MATT],
];
const CLOUD = [0, 1, 2, 3, 4, 5, 6].map((n): PropPart => {
  const [r, a] = [n === 0 ? 0 : 0.62, (n / 6) * Math.PI * 2];
  const at = [Math.cos(a) * r, 0.35 + (n % 2) * 0.12, Math.sin(a) * r];
  return ['ball', [0.85, 0.6, 0.85], SPORE, at, { detail: 10, alpha: 0.6, emissive: 0.2 }];
});
const FUSE: readonly PropPart[] = [
  ['ring', [2, 0.07], '#e0233d', [0, 0.06, 0], { emissive: 0.6, detail: 48 }],
  ['disc', [2], '#e0233d', [0, 0.03, 0], { alpha: 0.22, detail: 48 }],
];
/** Unregelmäßige Mooslichtung aus flachen Polstern, darunter Waldboden (auch ohne Host-Kulisse). */
const MOSS: readonly PropPart[] = [
  ['box', [60, 0.02, 44], '#5e8f3a', [0, -0.06, 0], { finish: 'matt' }],
  ...Array.from({ length: 11 }, (_, n): PropPart => {
    const x = ((n % 4) - 1.5) * 4.2 + (n > 7 ? 2 : 0);
    const z = (Math.floor(n / 4) - 1) * 3.1;
    const size = 6.2 + ((n * 5) % 3) * 0.5;
    const color = ['#a9c46c', '#9dba60', '#b4cc78'][n % 3] ?? '#a9c46c';
    const look = { finish: 'matt', detail: 28 } as const;
    return ['cyl', [size, size + 0.3, 0.05], color, [x, -0.02 + n * 0.002, z], look];
  }),
];
const STAGE_SCALE = [0.5, 0.85, 1.35] as const;
const TOADSTOOL_SCALE = 1.7;

class Pilzpfluecker extends KitMinigame<PilzLogic, PilzEvent> {
  private shrooms = new NodePool<TransformNode>(() => this.create(SHROOM, 'pilz'));
  private toadstools = new NodePool<TransformNode>(() => this.create(null, 'fliegenpilz'));
  private clouds = new NodePool<TransformNode>(() => this.create(CLOUD, 'sporenwolke'));
  private fuses = new NodePool<TransformNode>(() => this.create(FUSE, 'lunte'));

  constructor() {
    super(INFO, 'pilz', PilzLogic, PilzBot);
  }

  private create(parts: readonly PropPart[] | null, role: string): TransformNode {
    const stage = this.stage;
    if (!stage) throw new Error('Bühne fehlt');
    if (parts) return buildProp(stage, role, parts, stage.count);
    return placeProp(stage, 'fliegenpilz', { role, key: stage.count, turn: Math.PI }).root;
  }

  protected async build(stage: MinigameStage, _logic: PilzLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'draufsicht', ARENA, { zoom: 0.72 });
    stage.backdrop({ ...ARENA.area, groundY: -0.06, surface: 'wiese' });
    buildParts(stage, stage.node('moos'), MOSS, 'moos', 0);
    await stage.pace();
    placeProp(stage, 'baumstumpf', { x: -9.4, z: 4.6, turn: Math.PI, scale: 1.8 });
    placeProp(stage, 'ast', { x: 2.5, z: 6.3, turn: 2.8, scale: 1.9 });
    placeProp(stage, 'baumstumpf', { x: 9.6, z: -3.4, turn: 1, scale: 1.4 });
    await stage.pace();
    await this.shrooms.warm(stage, 6);
    await this.toadstools.warm(stage, 3);
    await this.clouds.warm(stage, 2);
    await this.fuses.warm(stage, 2);
    for (const player of ctx.players) {
      this.figures.set(player.slot, await SlotFigure.create(stage, player, { ringRadius: 0.55 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: PilzLogic): PilzEvent | null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.pick(slot) : null;
  }

  protected override status(slot: Slot, logic: PilzLogic) {
    const who = logic.picker(slot);
    return who && logic.clock.time < who.stunUntil ? 'Hatschi!' : undefined;
  }

  protected override banner(logic: PilzLogic) {
    return logic.clock.finale ? 'Pilzregen! Alles sprießt!' : undefined;
  }

  protected onEvent(event: PilzEvent, fx: Sdk.MinigameFx): void {
    switch (event.type) {
      case 'finale': {
        fx.sound('buzz');
        return;
      }
      case 'miss': {
        fx.sound('bump', { volume: 0.4 });
        return;
      }
      case 'pick':
        fx.sound(event.points > 5 ? 'score' : 'pop', { pitch: 1.3 - event.points / 25 });
        if (event.points > 5) fx.burst('sparkle', spot(event.shroom));
        return;
      case 'burst':
        fx.sound('pop', { volume: 0.6, pitch: 0.6 });
        {
          fx.burst('dust', spot(event.shroom), '#a8602c');
          return;
        }
      case 'kick': {
        fx.sound('tick', { pitch: 1.5 });
        return;
      }
      case 'cloud':
        if (event.change.type === 'active') fx.sound('whoosh', { pitch: 0.7 });
        return;
      case 'sneeze':
        fx.sound('hit', { pitch: 1.4 });
        {
          fx.shake(0.15);
          return;
        }
    }
  }

  protected sync(dt: number, logic: PilzLogic): void {
    const now = logic.clock.time;
    this.syncShrooms(logic, now);
    this.fuses.releaseAll();
    this.clouds.releaseAll();
    for (const { id, phase, shape, warnAt, activeAt } of logic.clouds.hazards) {
      if (this.over) break;
      const warn = phase === 'warn';
      const node = (warn ? this.fuses : this.clouds).acquire(id);
      node.position.set(shape.x, 0, shape.z);
      const grown = warn ? (now - warnAt) / (activeAt - warnAt) : 0.95 + Math.sin(now * 9) * 0.05;
      node.scaling.setAll(R.cloudRadius * Math.max(0.1, grown));
    }
    for (const who of logic.pickers) {
      const figure = this.figures.get(who.slot);
      const bent = now < who.busyUntil;
      figure?.place(who.x, who.z, who.heading);
      if (bent && !this.over) figure?.anim.play('hit');
      else figure?.show(walkerFigureState(who, now), dt, this.over);
    }
  }

  private syncShrooms(logic: PilzLogic, now: number): void {
    this.shrooms.releaseAll();
    this.toadstools.releaseAll();
    for (const shroom of logic.shrooms) {
      if (this.over) return;
      const node = (shroom.toadstool ? this.toadstools : this.shrooms).acquire(shroom.id);
      const stage = logic.stage(shroom);
      const age = now - shroom.bornAt;
      const pop = Math.min(1, age / 0.25);
      const ripe = stage === 2 || shroom.lit;
      node.position.set(shroom.x, 0, shroom.z);
      node.scaling.setAll(pop * (shroom.toadstool ? TOADSTOOL_SCALE : (STAGE_SCALE[stage] ?? 1)));
      node.rotation.z = ripe ? Math.sin(now * (shroom.lit ? 40 : 16)) * 0.12 : 0;
    }
  }
}

function spot({ x, z }: Mushroom) {
  return { x, y: 0.8, z };
}

export const pilzpfluecker: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Pilzpfluecker(),
};
