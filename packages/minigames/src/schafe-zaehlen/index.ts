/**
 * Schafe zählen (MG-141) – Ansicht: Weide mit vier Bahnen und einem Zaun quer davor. Die Herde kommt
 * von hinten auf die Kamera zu und springt. Beim Auflösen stehen alle Schafe in Reihen auf der
 * Weide, die Wölfe daneben, damit jeder nachzählen kann.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  KitMinigame,
  mergedPool,
  type MinigameStage,
  type NodePool,
  type PropPart,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, MinigameSecret, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { SchafeBot } from './bot.ts';
import { SCHAFE_ZAEHLEN_INFO as INFO } from './info.ts';
import { SCHAFE_RULES as R, SchafeLogic, type Animal, type SchafeEvent } from './logic.ts';

const LANE = 2.3;
const MEADOW = arenaLayout({
  form: 'bahnen',
  lanes: R.lanes,
  laneWidth: LANE,
  length: R.half * 2,
});
const WOOL = { finish: 'matt', detail: 12 } as const;
const WOOD = { finish: 'matt' } as const;
/** So viele stehen beim Auflösen nebeneinander. */
const ROW = 8;

const FLEECE: readonly PropPart[] = [
  ['ball', [0.95, 0.8, 1.25], '#fffaf0', [0, 0.72, 0], WOOL],
  ['ball', [0.5, 0.42, 0.5], '#fffaf0', [0, 1.12, 0.52], WOOL],
];
/** Schaf: dunkles Gesicht mit Hängeohren, vier Beine. */
const SHEEP: readonly PropPart[] = [
  ['ball', [0.42, 0.5, 0.42], '#3b3440', [0, 0.92, 0.76], WOOL],
  ['ball', [0.6, 0.14, 0.2], '#3b3440', [0, 1.02, 0.62], WOOL],
  ['box', [0.62, 0.42, 0.14], '#3b3440', [0, 0.2, 0.34], WOOL],
  ['box', [0.62, 0.42, 0.14], '#3b3440', [0, 0.2, -0.34], WOOL],
];
/** Wolf: lange graue Schnauze, spitze Ohren und ein grauer Schwanz, der unter dem Fell vorschaut. */
const WOLF: readonly PropPart[] = [
  ['ball', [0.46, 0.44, 0.5], '#8a94a6', [0, 0.95, 0.76], WOOL],
  ['box', [0.24, 0.2, 0.5], '#8a94a6', [0, 0.84, 1.08], WOOL],
  ['cyl', [0, 0.24, 0.46], '#8a94a6', [-0.18, 1.38, 0.66], WOOL],
  ['cyl', [0, 0.24, 0.46], '#8a94a6', [0.18, 1.38, 0.66], WOOL],
  ['ball', [0.3, 0.3, 1.1], '#8a94a6', [0, 1.15, -0.95], { ...WOOL, rot: [0.6] }],
  ['box', [0.62, 0.42, 0.14], '#8a94a6', [0, 0.2, 0.34], WOOL],
  ['box', [0.62, 0.42, 0.14], '#8a94a6', [0, 0.2, -0.34], WOOL],
];
const FENCE: readonly PropPart[] = [
  ['box', [R.lanes * LANE + 0.6, 0.12, 0.1], '#ffffff', [0, 0.62, 0], WOOD],
  ['box', [R.lanes * LANE + 0.6, 0.12, 0.1], '#ffffff', [0, 0.32, 0], WOOD],
  ...Array.from({ length: R.lanes + 1 }, (_, n): PropPart => {
    return ['box', [0.18, 0.95, 0.18], '#c98b4f', [(n - R.lanes / 2) * LANE, 0.45, 0], WOOD];
  }),
];

class SchafeZaehlen extends KitMinigame<SchafeLogic, SchafeEvent> {
  private fleeces: NodePool<TransformNode> | null = null;
  private sheep: NodePool<TransformNode> | null = null;
  private wolves: NodePool<TransformNode> | null = null;

  constructor() {
    super(INFO, 'schafe', SchafeLogic, SchafeBot);
  }

  protected async build(stage: MinigameStage, _logic: SchafeLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', MEADOW, { zoom: 0.84 });
    await buildArena(stage, MEADOW, { ort: 'garten', kulisse: true });
    buildProp(stage, 'zaun', FENCE, 0);
    this.fleeces = await mergedPool(stage, 'fell', FLEECE, 40);
    this.sheep = await mergedPool(stage, 'schaf', SHEEP, 33);
    this.wolves = await mergedPool(stage, 'wolf', WOLF, 8);
    for (const player of ctx.players) {
      await stage.pace();
      this.figures.set(player.slot, await SlotFigure.create(stage, player, { ringRadius: 0.6 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: SchafeLogic): SchafeEvent | null {
    if (input.type === 'move') logic.turn(slot, input.x, input.y);
    if (input.type === 'pick') return logic.lock(slot, input.option);
    return input.type === 'press' && input.button === 'a' ? logic.lock(slot) : null;
  }

  /** Die eigene Zahl steht nur am eigenen Controller. */
  getSecret(slot: Slot): MinigameSecret | null {
    return this.running ? (this.logic?.secretOf(slot) ?? null) : null;
  }

  protected override status(slot: Slot, logic: SchafeLogic) {
    const { phase } = logic.rounds;
    if (phase === 'fragen') return logic.dial(slot)?.locked ? 'gewählt ✓' : undefined;
    const guess = logic.guesses.find((entry) => entry.slot === slot);
    return phase === 'loesen' && guess ? `tippte ${String(guess.value)}` : undefined;
  }

  protected override banner({ factor, rounds, sheep }: SchafeLogic) {
    if (rounds.phase === 'loesen') return `Es waren ${String(sheep)} Schafe!`;
    if (rounds.phase === 'fragen') return 'Wie viele Schafe waren das?';
    if (rounds.phase !== 'zeigen') return undefined;
    return factor > 1 ? `Diese Herde zählt ${String(factor)}-fach!` : 'Schafe zählen!';
  }

  protected onEvent(event: SchafeEvent, fx: Sdk.MinigameFx, logic: SchafeLogic): void {
    switch (event.type) {
      case 'jump':
        fx.sound('pop', { volume: 0.16, pitch: 0.8 + (event.animal.lane % 4) * 0.12 });
        return;
      case 'locked':
        fx.sound('pop', { volume: 0.35 });
        return;
      case 'phase':
        if (event.phase === 'fragen') fx.sound('buzz', { volume: 0.3 });
        if (event.phase === 'loesen') fx.sound('score', { volume: 0.5 });
        return;
      case 'result': {
        const { closest, slot } = event.guess;
        const at = this.figures.get(slot)?.root.position;
        if (!closest || !at) return;
        const color = this.figures.get(slot)?.player.color;
        fx.burst(
          logic.dial(slot)?.value === logic.sheep ? 'confetti' : 'sparkle',
          { x: at.x, y: 1.8, z: at.z },
          color,
        );
      }
    }
  }

  protected sync(dt: number, logic: SchafeLogic): void {
    const { fleeces, sheep, wolves } = this;
    const { phase } = logic.rounds;
    for (const pool of [fleeces, sheep, wolves]) pool?.recycle();
    const solving = phase === 'loesen' || phase === 'ende';
    let [good, bad] = [0, 0];
    for (const animal of logic.herd) {
      const order = animal.wolf ? bad++ : good++;
      const at = solving ? parade(animal, order) : run(animal, logic);
      if (!at) continue;
      const own = animal.wolf ? wolves : sheep;
      for (const node of [fleeces?.acquire(animal.id), own?.acquire(animal.id)]) {
        node?.position.set(at.x, at.y, at.z);
        node?.rotation.set(at.lean, Math.PI, 0);
      }
    }
    for (const pool of [fleeces, sheep, wolves]) pool?.sweep();
    for (const [index, slot] of logic.slots.entries()) {
      const side = index % 2 === 0 ? -1 : 1;
      const x = side * (R.lanes * LANE * 0.5 + 1.5);
      const figure = this.figures.get(slot);
      figure?.place(x, index < 2 ? -3.4 : -0.6, Math.PI + side * -0.5);
      const guess = logic.guesses.find((entry) => entry.slot === slot);
      const stunned = solving && guess?.gain === 0;
      const chose = phase === 'fragen' && logic.dial(slot)?.locked === true;
      figure?.show({ stunned, dashing: chose, moving: false }, dt, this.over);
    }
  }
}

function run(animal: Animal, logic: SchafeLogic) {
  const z = logic.zOf(animal);
  if (z === null) return null;
  const jump = Math.max(0, 1 - (z / 1.5) ** 2);
  const hop = Math.abs(Math.sin(z * 2.4 + animal.id)) * 0.12;
  const x = (animal.lane - (R.lanes - 1) / 2) * LANE;
  return { x, y: jump * 1.15 + hop, z, lean: jump > 0 ? z * -0.3 : 0 };
}

/** Beim Auflösen: Schafe in Achterreihen, die Wölfe vorn in einer eigenen. */
function parade({ wolf }: Animal, order: number) {
  if (wolf) return { x: (order - 3) * 1.3, y: 0, z: -5.6, lean: 0 };
  const x = ((order % ROW) - (ROW - 1) / 2) * 1.12;
  return { x, y: 0, z: 5.6 - Math.floor(order / ROW) * 2.2, lean: 0 };
}

export const schafeZaehlen: Sdk.MinigameModule = {
  info: INFO,
  create: () => new SchafeZaehlen(),
};
