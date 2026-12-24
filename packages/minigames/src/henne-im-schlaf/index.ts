/**
 * Henne im Schlaf (MG-106) – Ansicht: von oben auf den Hühnerhof. Die Henne in der Mitte bebt umso
 * stärker, je unruhiger sie ist; ihre Augen sind der ganze Alarm.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, isStunned } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  KitMinigame,
  mergedPool,
  type MinigameStage,
  type NodePool,
  type PropPart,
  SLOT_COLOR,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { HenneBot } from './bot.ts';
import { HENNE_IM_SCHLAF_INFO as INFO } from './info.ts';
import { HENNE_RULES as R, HenneLogic, type HenneEvent, type Thief } from './logic.ts';

const YARD = arenaLayout({ form: 'rund', radius: R.radius });
const MATT = { finish: 'matt', detail: 24 } as const;
const LACK = { finish: 'lack', detail: 18 } as const;
const STRAW = '#e8c56a';

const HEN: readonly PropPart[] = [
  ['ball', [2.1, 1.7, 2.3], '#fff4e0', [0, 0.95, 0.1], LACK],
  ['ball', [1.15, 1.1, 1.05], '#fff4e0', [0, 1.75, -0.75], LACK],
  ['ball', [0.5, 1, 1.5], '#f0d9b0', [-1, 1, 0.2], LACK],
  ['ball', [0.5, 1, 1.5], '#f0d9b0', [1, 1, 0.2], LACK],
  ['ball', [0.26, 0.42, 0.34], '#e0233d', [0, 2.32, -0.95], LACK],
  ['ball', [0.26, 0.42, 0.34], '#e0233d', [0, 2.34, -0.62], LACK],
  ['cyl', [0, 0.34, 0.45], '#ffb52e', [0, 1.72, -1.4], { ...LACK, rot: [-Math.PI / 2], detail: 4 }],
  ['ball', [0.8, 1, 0.7], '#e0a860', [0, 1.4, 1.25], LACK],
];
const LIDS: readonly PropPart[] = [-0.3, 0.3].map((x): PropPart => {
  return ['box', [0.32, 0.08, 0.1], '#7a5230', [x, 1.95, -1.22], LACK];
});
/** Offene Augen: groß und wütend, von oben gut zu sehen. */
const EYES: readonly PropPart[] = [-0.34, 0.34].flatMap((x): PropPart[] => [
  ['ball', [0.58], '#ffffff', [x, 2.15, -1.08], { ...LACK, emissive: 0.3 }],
  ['ball', [0.28], '#e0233d', [x, 2.32, -1.28], { ...LACK, emissive: 0.3 }],
]);
const STARE: readonly PropPart[] = [
  ['ring', [3.6, 0.16], '#ff3b30', [0, 0.1, 0], { emissive: 0.8, detail: 36 }],
];
const NEST: readonly PropPart[] = [
  ['ring', [1.9, 0.42], STRAW, [0, 0.16, 0], { ...MATT, detail: 22 }],
  ['cyl', [1.7, 1.7, 0.08], '#c79a45', [0, 0.05, 0], MATT],
  ['ring', [2.3, 0.14], SLOT_COLOR, [0, 0.08, 0], { ...LACK, detail: 28 }],
];
const EGG: readonly PropPart[] = [
  ['ball', [0.42, 0.54, 0.42], '#fffaf0', [0, 0.24, 0], { ...LACK, emissive: 0.12 }],
];
const GOLD: readonly PropPart[] = [
  ['ball', [0.46, 0.58, 0.46], '#ffc21f', [0, 0.24, 0], { finish: 'glanz', emissive: 0.4 }],
];
const SNORE: readonly PropPart[] = [
  ['ball', [0.7], '#bfe3ff', [0, 0, 0], { alpha: 0.75, finish: 'glanz' }],
];

/** Eier unter der Henne, die zum Mitnehmen herausschauen. */
const CLUTCH = 7;

class HenneImSchlaf extends KitMinigame<HenneLogic, HenneEvent> {
  private readonly hen = new Map<string, TransformNode>();
  private eggs: NodePool<TransformNode> | null = null;
  private golds: NodePool<TransformNode> | null = null;
  /** Schon abgelieferte Eier je Nest (nur Bild). */
  private readonly laid = new Map<Slot, number>();

  constructor() {
    super(INFO, 'henne', HenneLogic, HenneBot);
  }

  protected async build(stage: MinigameStage, logic: HenneLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'draufsicht', YARD, { zoom: 0.84 });
    await buildArena(stage, YARD, { ort: 'garten', kulisse: true });
    buildProp(stage, 'henne-nest', NEST.slice(0, 2), 0, { scale: 1.55 });
    const hen = buildProp(stage, 'henne', HEN, 0);
    this.hen.set('henne', hen);
    this.hen.set('lider', buildProp(stage, 'lider', LIDS, 0, { parent: hen }));
    this.hen.set('augen', buildProp(stage, 'hennenaugen', EYES, 0, { parent: hen, hidden: true }));
    this.hen.set('blick', buildProp(stage, 'warnring', STARE, 0, { hidden: true }));
    this.hen.set('schnarch', buildProp(stage, 'schnarchblase', SNORE, 0));
    this.eggs = await mergedPool(stage, 'ei', EGG, CLUTCH + ctx.players.length * 9);
    this.golds = await mergedPool(stage, 'goldei', GOLD, ctx.players.length * 3);
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      await stage.pace();
      const nest = logic.thief(slot)?.nest ?? { x: 0, z: 0 };
      buildProp(stage, 'nest', NEST, slot, { x: nest.x, z: nest.z, slotColor });
      const figure = await SlotFigure.create(stage, player, { ringRadius: 0.5, badgeHeight: 1.9 });
      figure.root.scaling.scaleInPlace(0.82);
      this.figures.set(slot, figure);
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: HenneLogic): HenneEvent | null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.take(slot) : null;
  }

  protected override status(slot: Slot, logic: HenneLogic) {
    const eggs = logic.eggs(slot);
    return eggs > 0 ? `trägt ${eggs}` : undefined;
  }

  protected override banner({ hen, clock }: HenneLogic) {
    if (hen === 'wach') return 'Keiner rührt sich!';
    if (hen === 'blinzeln') return 'Sie blinzelt …';
    return clock.finale ? 'Endspurt, Eier zählen doppelt!' : undefined;
  }

  protected onEvent(event: HenneEvent, fx: Sdk.MinigameFx): void {
    if (!('thief' in event)) {
      if (event.type === 'blink') fx.sound('tick', { volume: 0.8, pitch: 0.6 });
      else if (event.type === 'wake') fx.sound('buzz', { volume: 0.7, pitch: 1.2 });
      else fx.sound('whoosh', { volume: 0.2, pitch: 0.6 });
      return;
    }
    const { thief } = event;
    const at = { x: thief.x, y: 1, z: thief.z };
    const color = this.figures.get(thief.slot)?.player.color;
    switch (event.type) {
      case 'take': {
        fx.sound(event.gold ? 'coin' : 'pop', { volume: 0.4, pitch: 1.2 });
        if (event.gold) fx.burst('sparkle', at, '#ffc21f');
        return;
      }
      case 'miss': {
        fx.sound('tick', { volume: 0.2 });
        return;
      }
      case 'home': {
        this.laid.set(thief.slot, (this.laid.get(thief.slot) ?? 0) + event.eggs);
        fx.sound(event.eggs >= 3 ? 'score' : 'coin', { volume: 0.6 });
        fx.burst('sparkle', at, color);
        return;
      }
      case 'peck': {
        fx.sound('hit', { volume: 0.7 });
        fx.burst('impact', at, '#fff4e0');
        if (event.eggs > 0) fx.shake(0.15);
      }
    }
  }

  protected sync(dt: number, logic: HenneLogic): void {
    const now = logic.clock.time;
    const awake = logic.hen === 'wach';
    const stirring = logic.hen === 'blinzeln';
    const hen = this.hen.get('henne');
    const fidget = logic.hen === 'schlaf' ? logic.unrest ** 2 * 0.09 : 0.1;
    if (hen) hen.rotation.z = Math.sin(now * (stirring ? 30 : 16)) * fidget;
    hen?.scaling.set(1, 1 + Math.sin(now * 2.2) * 0.04, 1);
    this.hen.get('lider')?.setEnabled(!awake && !(stirring && Math.sin(now * 22) > 0));
    this.hen.get('augen')?.setEnabled(awake || (stirring && Math.sin(now * 22) > 0));
    this.hen.get('blick')?.setEnabled(awake);
    const snore = this.hen.get('schnarch');
    // Die Schnarchblase wird kleiner, je leichter sie schläft.
    snore?.setEnabled(logic.hen === 'schlaf');
    snore?.position.set(0.75, 2.2, -1.3);
    snore?.scaling.setAll(Math.max(0.2, (1.25 - logic.unrest) * (1 + Math.sin(now * 2.2) * 0.25)));
    this.eggs?.releaseAll();
    this.golds?.releaseAll();
    for (let n = 0; n < CLUTCH; n++) {
      const angle = (n / CLUTCH) * Math.PI * 2;
      this.eggs?.acquire(n).position.set(Math.cos(angle) * 1.3, 0.12, Math.sin(angle) * 1.3);
    }
    for (const thief of logic.thieves) this.syncThief(thief, logic, now, dt);
  }

  private syncThief(thief: Thief, logic: HenneLogic, now: number, dt: number): void {
    const { slot, nest } = thief;
    const laid = Math.min(5, this.laid.get(slot) ?? 0);
    for (let n = 0; n < laid; n++) {
      const angle = n * 1.26;
      const egg = this.eggs?.acquire(100 + slot * 20 + n);
      egg?.position.set(nest.x + Math.cos(angle) * 0.45, 0.1, nest.z + Math.sin(angle) * 0.45);
    }
    for (let n = 0; n < logic.eggs(slot); n++) {
      // Goldene liegen obenauf.
      const golden = n >= logic.eggs(slot) - thief.gold;
      const egg = (golden ? this.golds : this.eggs)?.acquire(200 + slot * 20 + n);
      const wobble = Math.sin(now * 9 + n) * 0.05 * n;
      egg?.position.set(thief.x + wobble, 1.35 + n * 0.42, thief.z - 0.1);
    }
    const figure = this.figures.get(slot);
    figure?.place(thief.x, thief.z, thief.heading);
    figure?.show(
      { stunned: isStunned(thief, now), moving: logic.push(thief) > 0.1 },
      dt,
      this.over,
    );
  }
}

export const henneImSchlaf: Sdk.MinigameModule = {
  info: INFO,
  create: () => new HenneImSchlaf(),
};
