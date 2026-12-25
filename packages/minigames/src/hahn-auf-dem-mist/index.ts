/**
 * Hahn auf dem Mist (MG-224) – Ansicht: Misthaufen von der Seite, oben der Hahn. Hebt er die Flügel,
 * holt er Schwung. Balken über den Köpfen zeigen, wie viel Kraft noch da ist.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  type MinigameStage,
  type PropPart,
  SLOT_COLOR,
  SlotFigure,
  SoloMinigame,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { RoosterBot } from './bot.ts';
import { HAHN_AUF_DEM_MIST_INFO as INFO } from './info.ts';
import { RoosterLogic, type Climber, type RoosterEvent } from './logic.ts';

const YARD = arenaLayout({ form: 'eckig', halfX: 7.2, halfZ: 1.8 });
const MATT = { finish: 'matt', detail: 16 } as const;
const LACK = { finish: 'lack', detail: 18 } as const;
/** Höhe des Haufens und die drei Wege hinauf (unten, oben). */
const PEAK = 4.3;
const PATHS = [
  { from: { x: -5.6, z: -0.7 }, to: { x: -1.35, z: -0.6 }, heading: Math.PI / 2 },
  { from: { x: 5.6, z: -0.7 }, to: { x: 1.35, z: -0.6 }, heading: -Math.PI / 2 },
  { from: { x: 0.4, z: -2.3 }, to: { x: 0.1, z: -1.15 }, heading: 0 },
] as const;
const CLIMBER = 0.72;

const LAYERS = 9;
/** Haufen aus flachen Stufen, dazwischen Halme. */
const HEAP: readonly PropPart[] = [
  ...Array.from({ length: LAYERS }, (_, n): PropPart => {
    const width = 11.4 - n * 1.08;
    const size = [width, 0.62, 3.1 - n * 0.19];
    const color = n % 2 ? '#a3793f' : '#8d6532';
    return ['ball', size, color, [0, 0.18 + (n * PEAK) / LAYERS, 0.4], { ...MATT, detail: 24 }];
  }),
  ...Array.from({ length: LAYERS }, (_, n): PropPart => {
    const size = [10.6 - n * 1.08, PEAK / LAYERS, 2.6 - n * 0.19];
    return ['box', size, '#96703a', [0, 0.25 + (n * PEAK) / LAYERS, 0.4], MATT];
  }),
  ...Array.from({ length: 16 }, (_, n): PropPart => {
    const row = n % 8;
    const x = ((n * 37) % 100) / 100 - 0.5;
    const at = [x * (9 - row), 0.45 + row * 0.48, -1 + row * 0.08];
    return ['box', [0.7, 0.06, 0.06], '#e6c25a', at, { ...MATT, rot: [0, 0, (n % 5) * 0.4 - 0.8] }];
  }),
];
const ROOSTER: readonly PropPart[] = [
  ['ball', [1.1, 1, 1], SLOT_COLOR, [0, 0.8, 0.1], LACK],
  ['ball', [0.16, 0.42, 0.4], '#e8392e', [0, 2.08, 0], LACK],
  ['ball', [0.16, 0.36, 0.3], '#e8392e', [0, 2, 0.26], LACK],
  ['cyl', [0, 0.24, 0.36], '#ff9a3c', [0, 1.5, -0.62], { ...LACK, rot: [-Math.PI / 2] }],
  ['ball', [0.2, 1.2, 0.4], '#2f7d5b', [-0.12, 1.3, 0.85], { ...LACK, rot: [0.5] }],
  ['ball', [0.2, 1.1, 0.4], '#3b5bdb', [0.14, 1.2, 0.8], { ...LACK, rot: [0.7] }],
];
/** Flügel, der am Ursprung hängt und nach außen zeigt. */
const wing = (side: 1 | -1): readonly PropPart[] => [
  ['ball', [1.5, 0.24, 0.8], '#ffe0a3', [side * 0.7, 0, 0], LACK],
  ['ball', [0.9, 0.2, 0.6], SLOT_COLOR, [side * 1.2, -0.04, 0], LACK],
];
const GUST: readonly PropPart[] = [
  ['ring', [2, 0.12], '#dff4ff', [0, 0, 0], { detail: 36, emissive: 0.8, alpha: 0.7 }],
  ['ring', [2.6, 0.08], '#dff4ff', [0, -0.25, 0], { detail: 36, emissive: 0.8, alpha: 0.7 }],
];
const BAR: readonly PropPart[] = [['box', [1.1, 0.2, 0.06], '#2b3142', [0, 0, 0.05], MATT]];
const FILL: readonly PropPart[] = [
  ['box', [1, 0.13, 0.06], '#7ee081', [0.5, 0, 0], { ...LACK, emissive: 0.6 }],
];
const CLAW: readonly PropPart[] = [
  ['ring', [1.05, 0.14], '#ffe14d', [0, 0.45, 0], { ...LACK, emissive: 0.7, rot: [0.25] }],
  ['ring', [0.95, 0.14], '#ffe14d', [0, 0.95, 0], { ...LACK, emissive: 0.7, rot: [0.25] }],
];

type Meter = Record<'bar' | 'fill', TransformNode>;

class HahnAufDemMist extends SoloMinigame<RoosterLogic, RoosterEvent> {
  private readonly meters = new Map<Slot, Meter>();
  private readonly claws = new Map<Slot, TransformNode>();
  private readonly nodes = new Map<'hahn' | 'links' | 'rechts' | 'stoss', TransformNode>();

  constructor() {
    super(INFO, 'hahn', RoosterLogic, RoosterBot);
  }

  protected async build(stage: MinigameStage, logic: RoosterLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'seite', YARD, { zoom: 0.78, targetY: 3 });
    await buildArena(stage, YARD, { ort: 'garten', kulisse: true });
    buildProp(stage, 'misthaufen', HEAP, 0, { compact: true });
    this.nodes.set('stoss', buildProp(stage, 'windstoss', GUST, 0, { hidden: true }));
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      const solo = logic.isSolo(slot);
      await stage.pace();
      if (solo) {
        const at = { y: PEAK + 0.3, slotColor };
        this.nodes.set('hahn', buildProp(stage, 'hahn', ROOSTER, slot, { ...at, compact: true }));
        const y = at.y + 1.05;
        this.nodes.set('links', buildProp(stage, 'fluegel', wing(-1), 'l', { ...at, x: -0.4, y }));
        this.nodes.set('rechts', buildProp(stage, 'fluegel', wing(1), 'r', { ...at, x: 0.4, y }));
      } else this.claws.set(slot, buildProp(stage, 'krallen', CLAW, slot, { hidden: true }));
      this.meters.set(slot, {
        bar: buildProp(stage, 'kraftbalken', BAR, slot),
        fill: buildProp(stage, 'kraft', FILL, slot),
      });
      const figure = await SlotFigure.create(stage, player, { badgeHeight: solo ? 2.75 : 2.05 });
      if (!solo) figure.root.scaling.scaleInPlace(CLIMBER);
      this.figures.set(slot, figure);
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: RoosterLogic) {
    if (input.type === 'move' || input.type === 'pick' || input.button !== 'a') return null;
    return input.type === 'press' ? logic.press(slot) : logic.release(slot);
  }

  protected override status(slot: Slot, logic: RoosterLogic) {
    const who = logic.climber(slot);
    if (!who) return logic.windingSince === null ? undefined : 'holt Schwung';
    if (logic.isUp(who)) return 'ganz oben!';
    if (logic.slides(who)) return 'rutscht ab';
    return who.clinging ? 'krallt sich fest' : undefined;
  }

  protected onEvent(event: RoosterEvent, fx: Sdk.MinigameFx): void {
    const top = { x: 0, y: PEAK + 1.2, z: -0.5 };
    switch (event.type) {
      case 'wind': {
        fx.sound('tick', { volume: 0.5, pitch: 0.6 });
        return;
      }
      case 'feint': {
        fx.sound('pop', { pitch: 1.6 });
        return;
      }
      case 'gust': {
        fx.sound('whoosh', { pitch: 1.1 - event.strength * 0.4 });
        fx.burst('dust', top, '#e6c25a');
        fx.shake(0.1 + event.strength * 0.15);
        return;
      }
      case 'blown': {
        fx.sound('fall', { volume: 0.6 });
        fx.burst('smoke', this.spotOf(event.who.slot, 0.8), '#e6c25a');
        return;
      }
      case 'held': {
        fx.sound('bump', { volume: 0.4 });
        return;
      }
      case 'tired': {
        fx.sound('buzz', { volume: 0.3, pitch: 0.7 });
        return;
      }
      case 'top': {
        fx.sound('score');
        fx.burst('confetti', this.spotOf(event.who.slot, 1));
      }
    }
  }

  private spotOf(slot: Slot, lift: number) {
    const { x, y, z } = this.figures.get(slot)?.root.position ?? { x: 0, y: 0, z: 0 };
    return { x, y: y + lift, z };
  }

  protected sync(dt: number, logic: RoosterLogic): void {
    const now = logic.clock.time;
    const calm = this.over ? 0 : 1;
    const flap = Math.max(0, 1 - (now - logic.gustAt) * 3) * calm;
    // Flügel: hängen, heben sich beim Schwungholen und schlagen beim Stoß nach unten.
    const raise = logic.windingSince === null ? -0.9 : 0.35 + logic.strength * 0.8;
    const angle = flap > 0 ? raise - flap * 0.5 : raise;
    const [left, right] = [this.nodes.get('links'), this.nodes.get('rechts')];
    if (left) left.rotation.z = -angle;
    if (right) right.rotation.z = angle;
    const gust = this.nodes.get('stoss');
    gust?.setEnabled(flap > 0);
    gust?.position.set(0, PEAK + 0.6 - (1 - flap) * 2.6, 0);
    gust?.scaling.setAll(0.6 + (1 - flap) * (1 + logic.gust * 1.6));
    const boss = this.figures.get(logic.solo);
    boss?.place(0, 0, Math.PI, PEAK + 0.3);
    boss?.show({ stunned: false, moving: false }, dt, this.over);
    this.meter(logic.solo, 0, PEAK + 3.75, 0, logic.power);
    for (const [index, who] of logic.climbers.entries()) this.syncClimber(who, index, dt, logic);
  }

  private syncClimber(who: Climber, index: number, dt: number, logic: RoosterLogic): void {
    const path = PATHS[index] ?? PATHS[0];
    const { from, to } = path;
    const h = who.height;
    const x = from.x + (to.x - from.x) * h;
    const y = 0.15 + h * PEAK * 0.94;
    const z = from.z + (to.z - from.z) * h;
    const slides = logic.slides(who) && !this.over;
    const figure = this.figures.get(who.slot);
    figure?.place(x, z, this.over || logic.isUp(who) ? Math.PI : path.heading, y);
    const climbs = !who.clinging && !logic.isUp(who);
    figure?.show({ stunned: slides, moving: climbs, dashing: logic.isUp(who) }, dt, this.over);
    const claw = this.claws.get(who.slot);
    claw?.setEnabled(who.clinging && !this.over);
    claw?.position.set(x, y, z);
    this.meter(who.slot, x, y + 1.75, z - 0.2, who.power);
  }

  /** Kraftbalken: wird mit der Kraft kürzer. */
  private meter(slot: Slot, x: number, y: number, z: number, power: number): void {
    const meter = this.meters.get(slot);
    if (!meter) return;
    for (const node of [meter.bar, meter.fill]) node.setEnabled(!this.over);
    meter.bar.position.set(x, y, z);
    meter.fill.position.set(x - 0.5, y, z - 0.05);
    meter.fill.scaling.x = Math.max(0.02, power);
  }
}

export const hahnAufDemMist: Sdk.MinigameModule = {
  info: INFO,
  create: () => new HahnAufDemMist(),
};
