/**
 * Pudding-Tauziehen (MG-171) – Ansicht: Seitenansicht mit dem Puddingsee in der Mitte. Ringe fallen
 * im Takt herunter; berührt einer den Pudding, ist der Schlag. Ein goldener Ring zählt mehr.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildEmblem,
  buildProp,
  compactPool,
  createCamera,
  type MinigameStage,
  type NodePool,
  PairMinigame,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { TugBot } from './bot.ts';
import { PUDDING_TAUZIEHEN_INFO as INFO } from './info.ts';
import { TugLogic, type TugEvent } from './logic.ts';

const TABLE = arenaLayout({ form: 'eckig', halfX: 7.4, halfZ: 1.9 });
const MATT = { finish: 'matt', detail: 24 } as const;
const LACK = { finish: 'lack', detail: 32 } as const;
/** Oberfläche des Puddings; hier landen die Ringe. */
const TOP = 0.42;
const FALL = 3.1;

const LAKE: readonly PropPart[] = [
  ['cyl', [3.9, 3.5, 0.5], '#fff4dc', [0, 0.2, 0], LACK],
  ['cyl', [3.5, 3.5, 0.2], '#7a4526', [0, 0.36, 0], LACK],
  ['ball', [1.2, 0.3, 0.9], '#8d5530', [-0.6, 0.44, 0.4], LACK],
  ['ball', [0.8, 0.24, 0.7], '#8d5530', [0.8, 0.44, -0.3], LACK],
  ['ball', [0.7, 0.4, 0.7], '#fff8ea', [0.1, 0.56, 0.9], MATT],
  ['ball', [0.24], '#e0233d', [0.1, 0.84, 0.9], LACK],
];
const ring = (color: string, thick: number): readonly PropPart[] => [
  ['ring', [2.5, thick], color, [0, 0, 0], { ...LACK, detail: 40, emissive: 0.7 }],
];
const ROPE: readonly PropPart[] = [
  ['cyl', [0.17, 0.17, 13], '#d9a24a', [0, 0, 0], { ...MATT, rot: [0, 0, Math.PI / 2] }],
];
const FLAG: readonly PropPart[] = [
  ['box', [0.2, 0.6, 0.08], '#e0233d', [0, -0.32, 0], LACK],
  ['ball', [0.42], '#e0233d', [0, 0, 0], LACK],
];
const WEDGE: readonly PropPart[] = [
  ['box', [0.7, 0.16, 0.8], '#4dabf7', [0, 0.1, 0], { ...LACK, emissive: 0.4 }],
  ['box', [0.16, 0.42, 0.8], '#4dabf7', [0.3, 0.24, 0], { ...LACK, emissive: 0.4 }],
];

class PuddingTauziehen extends PairMinigame<TugLogic, TugEvent> {
  private readonly rings = new Map<'normal' | 'gold', NodePool<TransformNode>>();
  private readonly wedges = new Map<Slot, TransformNode>();
  private readonly acts = new Map<Slot, { button: 'a' | 'b'; at: number }>();
  private rope: TransformNode | null = null;
  private flag: TransformNode | null = null;

  constructor() {
    super(INFO, 'tauziehen', TugLogic, TugBot);
  }

  protected async build(stage: MinigameStage, logic: TugLogic) {
    createCamera(stage, 'seite', TABLE, { zoom: 0.62, targetY: 1.7 });
    await buildArena(stage, TABLE, { ort: 'kueche', kulisse: true });
    buildProp(stage, 'puddingsee', LAKE, 0, { compact: true });
    this.rope = buildProp(stage, 'seil', ROPE, 0);
    this.flag = buildProp(stage, 'schleife', FLAG, 0, { compact: true });
    this.rings.set('normal', await compactPool(stage, 'taktring', ring('#ffffff', 0.16), 3));
    this.rings.set('gold', await compactPool(stage, 'goldring', ring('#ffc93c', 0.3), 2));
    for (const side of [0, 1] as const) {
      const x = side === 0 ? -6.6 : 6.6;
      buildEmblem(stage, side, { x, y: 1.3, z: 1.6, tilt: -Math.PI / 2, scale: 0.7 });
    }
    for (const slot of logic.slots) {
      const turn = logic.sideOf(slot) === 0 ? 0 : Math.PI;
      this.wedges.set(slot, buildProp(stage, 'keil', WEDGE, slot, { turn, hidden: true }));
    }
    await this.addFigures(stage, logic, { ringRadius: 0.5 });
  }

  protected input(slot: Slot, input: MinigameInput, logic: TugLogic) {
    return input.type === 'press' ? logic.press(slot, input.button) : null;
  }

  protected override status(slot: Slot, logic: TugLogic) {
    if (logic.wet === logic.sideOf(slot)) return 'im Pudding!';
    return logic.slips(slot) ? 'rutscht aus' : undefined;
  }

  protected override banner(logic: TugLogic): string {
    const next = logic.beats[0];
    return next?.gold && !logic.paused ? 'Goldener Schlag!' : logic.sidesText;
  }

  protected onEvent(event: TugEvent, fx: Sdk.MinigameFx, logic: TugLogic): void {
    switch (event.type) {
      case 'grip':
      case 'slip': {
        const { button, slot, type } = event;
        if (type === 'grip') this.acts.set(slot, { button, at: logic.clock.time });
        fx.sound(type === 'grip' ? 'tick' : 'buzz', {
          volume: 0.4,
          pitch: button === 'a' ? 1 : 0.7,
        });
        return;
      }
      case 'tug': {
        fx.sound('bump', { volume: event.gold ? 0.9 : 0.5, pitch: event.gold ? 0.7 : 1 });
        const x = event.toward === null ? 0 : event.toward === 0 ? -1 : 1;
        fx.burst(event.gold ? 'sparkle' : 'dust', { x, y: TOP + 0.3, z: -0.6 });
        return;
      }
      case 'dunk': {
        fx.sound('splash');
        fx.burst('splash', { x: 0, y: TOP + 0.4, z: 0 }, '#7a4526');
        fx.shake(0.3);
        fx.sound('score');
      }
    }
  }

  protected sync(dt: number, logic: TugLogic): void {
    const now = logic.clock.time;
    for (const [kind, pool] of this.rings) {
      pool.recycle();
      for (const { at, gold, id } of logic.beats) {
        if (this.over || logic.paused || gold !== (kind === 'gold') || now > at + 0.12) continue;
        const y = TOP + 0.1 + Math.max(0, at - now) * FALL;
        pool.acquire(id).position.set(0, y, 0);
      }
      pool.sweep();
    }
    const shift = logic.rope * 1.7;
    this.rope?.position.set(shift, 0.92, -0.55);
    this.rope?.setEnabled(logic.wet === null);
    this.flag?.position.set(shift, 0.92, -0.62);
    for (const side of [0, 1] as const) {
      for (const [index, slot] of logic.crews[side].entries()) {
        const out = side === 0 ? -1 : 1;
        const act = this.acts.get(slot);
        const fresh = act !== undefined && now - act.at < 0.4 && !this.over;
        const wet = logic.wet === side && !this.over;
        const lean = fresh ? (act.button === 'a' ? -0.45 : -0.25) : -0.12;
        const x = wet ? out * (0.5 + index * 0.8) : out * (3 + index * 1.35) + shift * 0.55;
        const y = wet ? TOP - 0.55 : 0;
        const state = { stunned: wet || logic.slips(slot), moving: fresh && act.button === 'a' };
        this.pose(slot, { x, y, z: -0.1 - index * 0.25, heading: (-out * Math.PI) / 2 }, state, dt);
        const root = this.figures.get(slot)?.root;
        if (root) root.rotation.x = wet || this.over ? 0 : lean;
        const wedge = this.wedges.get(slot);
        wedge?.setEnabled(fresh && act.button === 'b');
        wedge?.position.set(x - out * 0.45, 0, -0.1 - index * 0.25);
      }
    }
  }
}

export const puddingTauziehen: Sdk.MinigameModule = {
  info: INFO,
  create: () => new PuddingTauziehen(),
};
