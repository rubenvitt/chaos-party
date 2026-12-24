/**
 * Kirschkern-Spucken (MG-069) – Ansicht: vier lange Bahnen von der Seite, links stehen alle auf
 * dem Kirschenteppich. Die Backen blähen sich, der Pfeil pendelt, Fähnchen merken sich die Weite.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  KitMinigame,
  type MinigameStage,
  type PropPart,
  SLOT_COLOR,
  SlotFigure,
  WindView,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { KernBot } from './bot.ts';
import { KIRSCHKERN_SPUCKEN_INFO as INFO } from './info.ts';
import { KERN_RULES as R, KernLogic, type KernEvent, type Spitter } from './logic.ts';

const FIELD = arenaLayout({ form: 'eckig', halfX: 8.6, halfZ: 4.6 });
/** Weite in Metern zur Welt; Höhen im gleichen Maßstab. */
const SCALE = 0.72;
const LINE_X = -7;
const LANE = 2.1;
const along = (d: number) => LINE_X + d * SCALE;
const METRES = [5, 10, 15, 20] as const;
const PIT = '#7a4a2a';
const MATT = { finish: 'matt', detail: 12 } as const;
const LACK = { finish: 'lack', detail: 16 } as const;

const TRACK: readonly PropPart[] = [
  ['box', [15.6, 0.06, 1.7], '#f3e2b8', [0.4, 0.05, 0], MATT],
  ['box', [0.24, 0.08, 1.7], SLOT_COLOR, [LINE_X + 0.45, 0.07, 0], { ...LACK, emissive: 0.3 }],
  ...METRES.map((d): PropPart => [
    'box',
    [0.1, 0.08, 1.7],
    '#ffffff',
    [along(d), 0.07, 0],
    { ...MATT, emissive: 0.4 },
  ]),
  // Je fünf Meter wird der rote Balken am Rand der Bahn länger.
  ...METRES.map((d, n): PropPart => {
    const long = 0.32 * (n + 1);
    return ['box', [long, 0.1, 0.2], '#e0233d', [along(d) + 0.12 + long / 2, 0.12, -0.68], MATT];
  }),
];
const CHEEKS: readonly PropPart[] = [
  ['ball', [0.44], '#ff9e8a', [0, 0, -0.34], { ...LACK, emissive: 0.15 }],
  ['ball', [0.44], '#ff9e8a', [0, 0, 0.34], { ...LACK, emissive: 0.15 }],
];
/** Pfeil nach +x, dreht um den Mund. */
const NEEDLE: readonly PropPart[] = [
  ['box', [1.2, 0.14, 0.14], SLOT_COLOR, [0.95, 0, 0], { ...LACK, emissive: 0.6 }],
  [
    'cyl',
    [0, 0.5, 0.5],
    SLOT_COLOR,
    [1.75, 0, 0],
    { detail: 8, rot: [0, 0, -1.57], emissive: 0.6 },
  ],
];
const STONE: readonly PropPart[] = [
  ['ball', [0.36, 0.28, 0.28], PIT, [0, 0, 0], { ...LACK, emissive: 0.15 }],
  ['ring', [0.4, 0.09], SLOT_COLOR, [0, 0, 0], { ...LACK, emissive: 0.6 }],
];
const FLAG: readonly PropPart[] = [
  ['cyl', [0.07, 0.07, 1], '#ffffff', [0, 0.5, 0], MATT],
  ['box', [0.5, 0.34, 0.06], SLOT_COLOR, [0.27, 0.82, 0], { ...LACK, emissive: 0.4 }],
];
const SPARROW: readonly PropPart[] = [
  ['ball', [0.62, 0.42, 0.42], '#9a6a42', [0, 0, 0], MATT],
  ['ball', [0.34], '#7a5230', [0.3, 0.16, 0], MATT],
  ['cyl', [0, 0.14, 0.22], '#ff9f1c', [0.54, 0.14, 0], { ...LACK, rot: [0, 0, -1.57] }],
  ['box', [0.3, 0.06, 0.9], '#c99b6e', [-0.05, 0.12, 0], MATT],
];

type Kit = Record<'cheeks' | 'needle' | 'stone' | 'flag', TransformNode> & {
  readonly z: number;
  readonly birds: readonly TransformNode[];
};

class KirschkernSpucken extends KitMinigame<KernLogic, KernEvent> {
  private readonly kits = new Map<Slot, Kit>();
  private wind: WindView | null = null;

  constructor() {
    super(INFO, 'kirschkern', KernLogic, KernBot);
  }

  protected async build(stage: MinigameStage, logic: KernLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', FIELD, {
      position: { x: 0, y: 10.4, z: -14.6 },
      target: { x: 0, y: 1.4, z: 0 },
    });
    await buildArena(stage, FIELD, { ort: 'garten', kulisse: true });
    this.wind = new WindView(stage, {
      halfX: 8,
      socks: [{ x: 8, z: 3.9 }],
      streaks: [3.4, 4.2, 5, 5.6].map((y) => ({ y, z: 3.6 })),
    });
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      // Platz 1 steht hinten, damit die Schilder in Leserichtung untereinander stehen.
      const z = ((ctx.players.length - 1) / 2 - index) * LANE;
      const own = { z, slotColor };
      await stage.pace();
      buildProp(stage, 'spuckbahn', TRACK, slot, own);
      this.kits.set(slot, {
        z,
        cheeks: buildProp(stage, 'backen', CHEEKS, slot, { ...own, hidden: true }),
        needle: buildProp(stage, 'winkelpfeil', NEEDLE, slot, { ...own, hidden: true }),
        stone: buildProp(stage, 'kirschkern', STONE, slot, { ...own, hidden: true }),
        flag: buildProp(stage, 'faehnchen', FLAG, slot, { ...own, hidden: true }),
        birds: logic.sparrows.map(({ id }) =>
          buildProp(stage, 'spatz', SPARROW, slot * 10 + id, { z }),
        ),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: KernLogic) {
    if (input.type !== 'press' && input.type !== 'release') return null;
    if (input.button !== 'a') return null;
    return input.type === 'press' ? logic.press(slot) : logic.release(slot);
  }

  protected override status(slot: Slot, logic: KernLogic) {
    const who = logic.spitter(slot);
    if (!who) return undefined;
    if (who.phase === 'verschluckt') return 'verschluckt!';
    if (who.phase === 'fertig') return `beste ${String(who.best)} m`;
    return who.pits === 0 ? 'fertig' : '●'.repeat(who.pits);
  }

  protected onEvent(event: KernEvent, fx: Sdk.MinigameFx): void {
    const { d = 0, h = 0, slot, type } = event;
    const z = (slot && this.kits.get(slot)?.z) ?? 0;
    const color = slot ? this.figures.get(slot)?.player.color : undefined;
    const at = { x: along(d), y: 0.3 + h * SCALE, z };
    switch (type) {
      case 'set': {
        fx.sound('tick', { volume: 0.35, pitch: 1.2 });
        return;
      }
      case 'spit': {
        fx.sound('pop', { volume: 0.6, pitch: 1.4 });
        return;
      }
      case 'gulp': {
        fx.sound('lose', { volume: 0.35, pitch: 1.2 });
        fx.burst('smoke', { x: LINE_X, y: 1.6, z });
        return;
      }
      case 'land': {
        fx.sound(d > 15 ? 'coin' : 'bump', { volume: 0.45, pitch: 1.2 });
        fx.burst(d > 15 ? 'confetti' : 'dust', at, d > 15 ? color : undefined);
        return;
      }
      case 'snap': {
        fx.sound('pop', { volume: 0.5, pitch: 1.9 });
        fx.burst('impact', at, '#9a6a42');
        return;
      }
      case 'wind': {
        fx.sound('whoosh', { volume: 0.5, pitch: 0.6 });
      }
    }
  }

  protected sync(dt: number, logic: KernLogic): void {
    const now = logic.clock.time;
    this.wind?.sync(this.over ? 0 : logic.wind / R.wind, now, dt);
    for (const who of logic.spitters) this.syncOne(who, now, dt, logic);
  }

  private syncOne(who: Spitter, now: number, dt: number, logic: KernLogic): void {
    const { last, phase, power, slot } = who;
    const kit = this.kits.get(slot);
    const figure = this.figures.get(slot);
    if (!kit || !figure) return;
    const { birds, cheeks, flag, needle, stone, z } = kit;
    const loaded = (phase === 'backen' || phase === 'winkel') && !this.over;
    cheeks.setEnabled(loaded);
    // Kurz vor dem Platzen zittern die Backen.
    const shake = power > 0.85 && phase === 'backen' ? Math.sin(now * 60) * 0.08 : 0;
    cheeks.scaling.setAll(0.5 + power * 0.8 + shake);
    cheeks.position.set(LINE_X + 0.15, 1.15, z);
    needle.setEnabled(phase === 'winkel' && !this.over);
    needle.position.set(LINE_X + 0.2, 1.15, z);
    needle.rotation.z = (logic.deg(who) * Math.PI) / 180;
    const pit = logic.pits.find((other) => other.slot === slot);
    stone.setEnabled(pit !== undefined && !this.over);
    if (pit) stone.position.set(along(pit.d), 0.3 + pit.h * SCALE, z);
    stone.rotation.z = -now * 9;
    flag.setEnabled(last !== null);
    flag.position.x = along(last ?? 0);
    for (const [n, bird] of birds.entries()) {
      const at = logic.sparrows[n];
      bird.setEnabled(at !== undefined && !this.over);
      if (!at) continue;
      bird.position.set(along(at.d), 0.3 + at.h * SCALE + Math.sin(now * 7 + n) * 0.06, z);
      bird.rotation.set(Math.sin(now * 20 + n) * 0.35, at.dir > 0 ? 0 : Math.PI, 0);
    }
    const sick = phase === 'verschluckt';
    figure.place(LINE_X - 0.3, z, this.over ? Math.PI : Math.PI / 2);
    figure.show({ stunned: sick, moving: false, dashing: phase === 'flug' }, dt, this.over);
  }
}

export const kirschkernSpucken: Sdk.MinigameModule = {
  info: INFO,
  create: () => new KirschkernSpucken(),
};
