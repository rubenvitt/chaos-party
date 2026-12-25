/**
 * Wäsche vorm Gewitter (MG-184) – Ansicht von der Seite: die lange Leine, links der Korb, von rechts
 * schiebt sich die Regenwand heran. Der Windsack stellt sich auf, bevor die Bö kommt.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, isLaneMoving } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  CoopMinigame,
  createCamera,
  GoodsPools,
  mergedPool,
  type MinigameStage,
  type NodePool,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { LaundryBot } from './bot.ts';
import { WAESCHE_GEWITTER_INFO as INFO } from './info.ts';
import { LAUNDRY_RULES as R, LaundryLogic, type Helper, type LaundryEvent } from './logic.ts';

const YARD = arenaLayout({ form: 'eckig', halfX: 9.2, halfZ: 1.9 });
const LINE = { y: 2.75, z: 0.9 } as const;
const MATT = { finish: 'matt', detail: 12 } as const;
const LACK = { finish: 'lack', detail: 14 } as const;
const STREAKS = 9;

const ROPE: readonly PropPart[] = [
  ['box', [17.8, 0.05, 0.05], '#fffaf0', [0, LINE.y, LINE.z], MATT],
  ...[-8.9, -3, 3, 8.9].map((x): PropPart => {
    return ['cyl', [0.16, 0.2, LINE.y + 0.2], '#a8683a', [x, LINE.y / 2, LINE.z], MATT];
  }),
];
const BASKET: readonly PropPart[] = [
  ['cyl', [1.7, 1.3, 0.8], '#c98b4f', [0, 0.4, 0], { ...MATT, detail: 20 }],
  ['ring', [1.7, 0.16], '#8a5a3c', [0, 0.8, 0], { ...MATT, detail: 24 }],
  ['ball', [1.4, 0.5, 1.4], '#ffffff', [0, 0.76, 0], MATT],
];
const POLE: readonly PropPart[] = [['cyl', [0.1, 0.12, 4.2], '#dfe6ef', [0, 2.1, 0], LACK]];
/** Windsack, hängt entlang −y; der Drehpunkt sitzt oben am Mast. */
const SOCK: readonly PropPart[] = [
  ['cyl', [0.5, 0.42, 0.45], '#ff7a1f', [0, -0.25, 0], LACK],
  ['cyl', [0.42, 0.34, 0.45], '#ffffff', [0, -0.7, 0], LACK],
  ['cyl', [0.34, 0.24, 0.45], '#ff7a1f', [0, -1.15, 0], LACK],
];
/** Socke, Hemd, Laken; oben die Klammer bei y = 0. */
const cloths = ([sock, shirt, sheet]: readonly [string, string, string]): PropPart[][] => [
  [
    ['box', [0.24, 0.55, 0.14], sock, [0, -0.3, 0], MATT],
    ['box', [0.42, 0.2, 0.14], sock, [0.1, -0.6, 0], MATT],
  ],
  [
    ['box', [0.6, 0.75, 0.12], shirt, [0, -0.42, 0], MATT],
    ['box', [0.95, 0.24, 0.12], shirt, [0, -0.2, 0], MATT],
  ],
  [
    ['box', [1.05, 1.2, 0.1], sheet, [0, -0.62, 0], MATT],
    ['box', [1.05, 0.14, 0.12], '#ff9fc4', [0, -1.1, 0], MATT],
  ],
];
const DRY = cloths(['#e8574d', '#ffd43b', '#fffaf0']);
const SOAKED = cloths(['#7b4a63', '#8a8a5a', '#8fa9c4']);
const RAIN: readonly PropPart[] = [
  ['box', [1, 5.2, 3.6], '#4a6fa5', [0.5, 2.6, 0.2], { alpha: 0.42, emissive: 0.2 }],
];
const CLOUD: readonly PropPart[] = [
  ['ball', [3.2, 1.3, 2], '#5a6478', [0.8, 0, 0], MATT],
  ['ball', [2.4, 1.5, 1.8], '#6b768c', [2.6, 0.25, 0], MATT],
  ['ball', [3, 1.2, 1.8], '#5a6478', [4.4, 0, 0], MATT],
];
const STREAK: readonly PropPart[] = [
  ['box', [1.7, 0.05, 0.05], '#ffffff', [0, 0, 0], { emissive: 0.7, alpha: 0.7 }],
];

class WaescheGewitter extends CoopMinigame<LaundryLogic, LaundryEvent> {
  private dry: GoodsPools | null = null;
  private soaked: GoodsPools | null = null;
  private streaks: NodePool<TransformNode> | null = null;
  private rain: TransformNode | null = null;
  private cloud: TransformNode | null = null;
  private sock: TransformNode | null = null;

  constructor() {
    super(INFO, 'waesche', LaundryLogic, LaundryBot);
  }

  protected async build(stage: MinigameStage) {
    createCamera(stage, 'seite', YARD, { zoom: 0.72, targetY: 1.9 });
    await buildArena(stage, YARD, { ort: 'garten', kulisse: true });
    buildProp(stage, 'waescheleine', ROPE, 0, { compact: true });
    buildProp(stage, 'waeschekorb', BASKET, 0, { x: R.basket, z: 0.2, compact: true });
    buildProp(stage, 'windmast', POLE, 0, { x: -5.9, z: 1.5 });
    this.sock = buildProp(stage, 'windsack', SOCK, 0, { x: -5.9, y: 4.1, z: 1.5, compact: true });
    this.rain = buildProp(stage, 'regenwand', RAIN, 0, { hidden: true });
    this.cloud = buildProp(stage, 'gewitterwolke', CLOUD, 0, { compact: true });
    this.dry = await GoodsPools.create(stage, 'waesche', DRY, 12);
    this.soaked = await GoodsPools.create(stage, 'nasse-waesche', SOAKED, 10);
    this.streaks = await mergedPool(stage, 'boe', STREAK, STREAKS);
    await this.addFigures(stage, { ringRadius: 0.45 });
  }

  protected input(slot: Slot, input: MinigameInput, logic: LaundryLogic) {
    if (input.type === 'move') return logic.setStick(slot, input.x);
    return input.type === 'press' && input.button === 'a' ? logic.press(slot) : null;
  }

  protected override status(slot: Slot, logic: LaundryLogic) {
    if (logic.warning !== null || logic.gusty) return 'Bö! Stehen!';
    const load = logic.helper(slot)?.pile.length ?? 0;
    return load >= R.most ? 'Arme voll!' : undefined;
  }

  protected onEvent(event: LaundryEvent, fx: Sdk.MinigameFx, logic: LaundryLogic): void {
    switch (event.type) {
      case 'pluck': {
        fx.sound('pop', { volume: 0.5, pitch: 1 + event.who.pile.length * 0.12 });
        return;
      }
      case 'basket': {
        fx.sound('score', { pitch: 0.9 + Math.min(event.points, 10) * 0.05 });
        fx.burst('sparkle', { x: R.basket, y: 1.2, z: 0 }, '#ffe14d');
        return;
      }
      case 'blown': {
        fx.sound('fall', { volume: 0.6 });
        fx.burst('smoke', { x: event.who.x, y: 1.4, z: -0.4 });
        return;
      }
      case 'warn': {
        fx.sound('tick', { pitch: 0.7 });
        return;
      }
      case 'gust': {
        fx.sound('whoosh', { pitch: 0.6 });
        fx.shake(0.06);
        return;
      }
      case 'rain': {
        fx.sound('splash', { volume: 0.5, pitch: 0.6 });
        fx.burst('splash', { x: logic.rainX, y: 0.4, z: 0 }, '#4a6fa5');
      }
    }
  }

  protected sync(dt: number, logic: LaundryLogic): void {
    const now = logic.clock.time;
    this.dry?.begin();
    this.soaked?.begin();
    for (const { at, id, kind, wet, x } of logic.cloths) {
      if (at !== 'leine' && at !== 'boden') continue;
      const node = (wet ? this.soaked : this.dry)?.put(
        kind,
        id,
        at === 'leine' ? { x, ...LINE } : { x, y: 0.16, z: -0.15 },
      );
      // Am Boden liegt sie flach, auf der Leine schaukelt sie.
      const sway = logic.gusty ? 0.7 : 0.08;
      node?.rotation.set(at === 'boden' ? 1.45 : Math.sin(now * 3 + id) * sway, 0, 0);
    }
    for (const who of logic.helpers) this.syncHelper(who, logic, now, dt);
    this.dry?.end();
    this.soaked?.end();
    this.weather(logic, now);
  }

  private syncHelper(who: Helper, logic: LaundryLogic, now: number, dt: number): void {
    const z = -0.35 - logic.helpers.indexOf(who) * 0.4;
    const stunned = now < who.startledUntil;
    const heading = (who.facing * Math.PI) / 2;
    this.pose(who.slot, { x: who.x, z, heading }, { stunned, moving: isLaneMoving(who) }, dt);
    if (this.over) return;
    for (const [n, { id, kind, wet }] of who.pile.entries()) {
      const at = { x: who.x + who.facing * 0.45, y: 1.02 + n * 0.17, z };
      const node = (wet ? this.soaked : this.dry)?.put(kind, id, at, 0.7);
      node?.rotation.set(1.5, 0, 0);
    }
  }

  private weather(logic: LaundryLogic, now: number): void {
    const { gusty, rainX, warning } = logic;
    const edge = 10.5;
    this.rain?.setEnabled(rainX < edge);
    this.rain?.position.set(rainX, 0, 0);
    if (this.rain) this.rain.scaling.x = Math.max(0.05, edge - rainX);
    this.cloud?.position.set(Math.min(rainX, 8.4), 5.1, 0.6);
    // Der Wind kommt von rechts, der Sack weht nach links.
    const lift = gusty ? 1.45 : warning === null ? 0.12 : 0.3 + warning * 1.1;
    this.sock?.rotation.set(0, 0, -lift - Math.sin(now * 9) * 0.06);
    this.streaks?.recycle();
    if ((gusty || (warning ?? 0) > 0.4) && !this.over)
      for (let n = 0; n < STREAKS; n++) {
        const x = 9 - ((now * 14 + n * 4.3) % 18);
        this.streaks?.acquire(n).position.set(x, 0.6 + ((n * 0.73) % 3.4), -0.9 + (n % 3) * 0.6);
      }
    this.streaks?.sweep();
  }
}

export const waescheGewitter: Sdk.MinigameModule = {
  info: INFO,
  create: () => new WaescheGewitter(),
};
