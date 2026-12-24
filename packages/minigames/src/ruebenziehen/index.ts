/**
 * Rübenziehen (MG-055) – Ansicht: vier Beete von der Seite. Die Rübe kommt Zug um Zug aus der Erde
 * und trägt die Figur mit hoch. Wackeln die Blätter, zieht sie gleich zurück.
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
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { RuebenBot } from './bot.ts';
import { RUEBENZIEHEN_INFO as INFO } from './info.ts';
import { RUEBEN_RULES as R, RuebenLogic, type Puller, type RuebenEvent } from './logic.ts';

const FIELD = arenaLayout({ form: 'eckig', halfX: 6, halfZ: 2.4 });
const LANE = 2.95;
/** So weit (m) ragt eine ganz gezogene Rübe je Größe aus der Erde. */
const TALL = [1.5, 2, 2.6] as const;
const EARTH = '#7a4e2d';
const ROOT = '#f4ecff';
const MATT = { finish: 'matt', detail: 14 } as const;
const LACK = { finish: 'lack', detail: 16 } as const;

const BED: readonly PropPart[] = [
  ['cyl', [2, 2.5, 0.5], EARTH, [0, 0.25, 0], { ...MATT, detail: 20 }],
  ['ring', [2.25, 0.18], SLOT_COLOR, [0, 0.12, 0], { ...LACK, detail: 24 }],
  ['ball', [0.5, 0.3, 0.4], '#8f5f38', [-0.7, 0.5, -0.5], MATT],
  ['ball', [0.4, 0.26, 0.4], '#8f5f38', [0.75, 0.5, -0.4], MATT],
];
/** Rübe mit Gesicht; der Ursprung ist ihre Oberkante. */
const TURNIP: readonly PropPart[] = [
  ['ball', [1.3, 0.8, 1.2], '#b04fc4', [0, -0.35, 0], { ...LACK, detail: 20 }],
  ['cyl', [1.26, 0.1, 1.9], ROOT, [0, -1.35, 0], { ...MATT, detail: 20 }],
  ['ball', [0.17], '#2b2426', [-0.24, -0.62, -0.58], LACK],
  ['ball', [0.17], '#2b2426', [0.24, -0.62, -0.58], LACK],
  ['ball', [0.34, 0.12, 0.1], '#8a2f5a', [0, -0.88, -0.54], LACK],
];
const LEAVES: readonly PropPart[] = [-0.7, -0.25, 0.25, 0.7].map((lean): PropPart => {
  const at = [Math.sin(lean) * 0.55, 0.5, Math.abs(lean) * 0.15];
  return ['ball', [0.36, 1.2, 0.16], '#4fb84a', at, { ...MATT, rot: [0, 0, -lean] }];
});
const CROP: readonly PropPart[] = [
  ['ball', [0.5, 0.4, 0.5], '#b04fc4', [0, 0.35, 0], MATT],
  ['cyl', [0.44, 0.06, 0.4], ROOT, [0, 0.14, 0], MATT],
  ['ball', [0.14, 0.34, 0.1], '#4fb84a', [0, 0.62, 0], MATT],
];
const GLOVE: readonly PropPart[] = [
  ['ball', [0.36, 0.32, 0.36], '#ffffff', [0, 0, 0], LACK],
  ['cyl', [0.26, 0.26, 0.16], SLOT_COLOR, [0, -0.18, 0], LACK],
];
const ALARM: readonly PropPart[] = [
  ['cyl', [0.3, 0.18, 0.62], '#ff3b30', [0, 0.45, 0], { ...LACK, emissive: 0.5 }],
  ['ball', [0.24], '#ff3b30', [0, 0, 0], { ...LACK, emissive: 0.5 }],
];

interface Bed extends Record<'turnip' | 'leaves' | 'alarm', TransformNode> {
  readonly x: number;
  readonly gloves: Record<'a' | 'b', TransformNode>;
  readonly crop: readonly TransformNode[];
  lift: number;
}

class Ruebenziehen extends KitMinigame<RuebenLogic, RuebenEvent> {
  private readonly beds = new Map<Slot, Bed>();

  constructor() {
    super(INFO, 'rueben', RuebenLogic, RuebenBot);
  }

  protected async build(stage: MinigameStage, _logic: RuebenLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'seite', FIELD, { zoom: 0.76, targetY: 2.1 });
    await buildArena(stage, FIELD, { ort: 'garten', kulisse: true });
    const count = ctx.players.length;
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const x = (index - (count - 1) / 2) * LANE;
      await stage.pace();
      buildProp(stage, 'beet', BED, slot, { x, slotColor });
      const turnip = buildProp(stage, 'ruebe', TURNIP, slot, { x });
      const glove = (key: 'a' | 'b') =>
        buildProp(stage, 'handschuh', GLOVE, `${String(slot)}${key}`, { slotColor });
      this.beds.set(slot, {
        x,
        turnip,
        leaves: buildProp(stage, 'ruebenblaetter', LEAVES, slot, { parent: turnip }),
        alarm: buildProp(stage, 'warnzeichen', ALARM, slot, { x: x + 0.95, hidden: true }),
        gloves: { a: glove('a'), b: glove('b') },
        crop: R.sizes.map((_, n) =>
          buildProp(stage, 'ernte', CROP, `${String(slot)}-${String(n)}`, {
            x: x + (n - 1) * 0.55,
            y: 0,
            z: -1.75,
            hidden: true,
          }),
        ),
        lift: 0,
      });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: RuebenLogic) {
    return input.type === 'press' ? logic.pull(slot, input.button) : null;
  }

  protected override status(slot: Slot, logic: RuebenLogic) {
    const me = logic.puller(slot);
    if (!me) return undefined;
    const mood = logic.mood(me);
    if (mood === 'zieht') return 'Loslassen!';
    return mood === 'warnt' ? 'Blätter wackeln' : `Rübe ${String(me.turnip + 1)} von 3`;
  }

  protected onEvent({ type, slot }: RuebenEvent, fx: Sdk.MinigameFx, logic: RuebenLogic): void {
    const at = { x: this.beds.get(slot)?.x ?? 0, y: 1, z: -0.6 };
    switch (type) {
      case 'pull': {
        fx.sound('tick', { volume: 0.25, pitch: 0.8 + (logic.puller(slot)?.grip ?? 0) * 0.12 });
        return;
      }
      case 'slip': {
        fx.sound('hit', { volume: 0.2, pitch: 1.5 });
        return;
      }
      case 'warn': {
        fx.sound('whoosh', { volume: 0.35, pitch: 1.6 });
        return;
      }
      case 'tug': {
        fx.sound('bump', { volume: 0.4 });
        fx.burst('dust', at, EARTH);
        return;
      }
      case 'fall': {
        fx.sound('fall', { volume: 0.7 });
        fx.burst('impact', at, EARTH);
        return;
      }
      case 'pop': {
        fx.sound('pop');
        fx.burst('confetti', at);
        return;
      }
      case 'done': {
        fx.sound('cheer');
        fx.burst('confetti', at);
        fx.burst('stars', at);
      }
    }
  }

  protected sync(dt: number, logic: RuebenLogic): void {
    for (const me of logic.pullers) this.syncOne(me, logic, dt);
  }

  private syncOne(me: Puller, logic: RuebenLogic, dt: number): void {
    const bed = this.beds.get(me.slot);
    const figure = this.figures.get(me.slot);
    if (!bed || !figure) return;
    const now = logic.clock.time;
    const { x, turnip, leaves, alarm, gloves, crop } = bed;
    const mood = this.over ? 'ruhig' : logic.mood(me);
    const share = me.height / (R.sizes[me.turnip] ?? 1);
    const tall = TALL[me.turnip] ?? 2;
    bed.lift += (share * tall - bed.lift) * Math.min(1, dt * 14);
    // Zieht sie zurück, sackt sie sichtbar ein.
    const sink = mood === 'zieht' ? 0.2 + Math.sin(now * 40) * 0.05 : 0;
    turnip.position.y = 0.55 + bed.lift - sink;
    turnip.scaling.setAll(0.72 + me.turnip * 0.16);
    leaves.rotation.z = mood === 'ruhig' ? Math.sin(now * 2) * 0.05 : Math.sin(now * 38) * 0.4;
    alarm.setEnabled(mood !== 'ruhig');
    alarm.position.y = turnip.position.y + 1.1;
    const down = now < me.fallenUntil;
    const next = me.hand === 'a' ? 'b' : 'a';
    for (const key of ['a', 'b'] as const) {
      const away = key === 'a' ? -1 : 1;
      // Der Handschuh, der dran ist, greift höher und ist größer.
      const reach = key === next ? 0.5 : 0.15;
      gloves[key].scaling.setAll(key === next ? 1.4 : 0.9);
      gloves[key].setEnabled(!down && !this.over);
      gloves[key].position.set(x + away * 0.42, turnip.position.y + reach, -0.35);
    }
    for (const [n, item] of crop.entries())
      item.setEnabled(n < me.turnip || logic.winner === me.slot);
    if (down) figure.place(x - 0.9, 0.9, Math.PI, 0.05);
    else figure.place(x, 0.75, Math.PI, 0.5 + bed.lift * 0.75);
    figure.show({ stunned: down, moving: now - me.pulledAt < 0.3 }, dt, this.over);
  }
}

export const ruebenziehen: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Ruebenziehen(),
};
