/**
 * Gleiche Antwort (MG-118) – Ansicht: Spielteppich von oben mit vier Feldern, links, hinten, rechts
 * und vorn wie am Stick. In jedem liegt eine Antwort zum Anschauen, daneben die Herzen des Publikums.
 * Beim Aufdecken hüpfen alle in ihr Feld; das vollste leuchtet.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  mergedPool,
  VoteMinigame,
  type MinigameStage,
  type NodePool,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { AntwortBot } from './bot.ts';
import { GLEICHE_ANTWORT_INFO as INFO } from './info.ts';
import { ANSWERS, AntwortLogic, type AntwortEvent } from './logic.ts';
import { QUESTIONS } from './questions.ts';

const CARPET = arenaLayout({ form: 'eckig', halfX: 7.4, halfZ: 5 });
const LACK = { finish: 'lack', detail: 14, emissive: 0.15 } as const;
const MATT = { finish: 'matt' } as const;
/** Felder wie am Stick: links, oben, rechts, unten. */
const FIELDS = [
  { x: -3, z: -0.45, color: '#ffa8a8' },
  { x: 1.25, z: 2, color: '#a5d8ff' },
  { x: 5.3, z: -0.45, color: '#b2f2bb' },
  { x: 1.25, z: -2.8, color: '#ffec99' },
] as const;
const HEART: readonly PropPart[] = [
  ['ball', [0.36, 0.2, 0.36], '#e0233d', [-0.13, 0.1, 0.1], LACK],
  ['ball', [0.36, 0.2, 0.36], '#e0233d', [0.13, 0.1, 0.1], LACK],
  ['box', [0.33, 0.18, 0.33], '#e0233d', [0, 0.1, -0.04], { ...LACK, rot: [0, Math.PI / 4] }],
];
const GLOW: readonly PropPart[] = [
  ['box', [4.5, 0.08, 2.4], '#ffd43b', [0, 0.05, 0], { finish: 'lack', emissive: 0.7 }],
];

class GleicheAntwort extends VoteMinigame<'antworten' | 'zeigen', AntwortEvent, AntwortLogic> {
  private readonly things = new Map<string, TransformNode>();
  private readonly glows: TransformNode[] = [];
  private hearts: NodePool<TransformNode> | null = null;

  constructor() {
    super(INFO, 'antwort', AntwortLogic, AntwortBot);
  }

  protected async build(stage: MinigameStage, _logic: AntwortLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'draufsicht', CARPET, { zoom: 0.62 });
    await buildArena(stage, CARPET, { ort: 'spielzimmer', kulisse: true });
    for (const [index, { x, z, color }] of FIELDS.entries()) {
      const field: PropPart = ['box', [4.2, 0.08, 2.1], color, [0, 0.07, 0], MATT];
      buildProp(stage, 'antwortfeld', [field], index, { x, z });
      this.glows.push(buildProp(stage, 'gewinnerfeld', GLOW, index, { x, z, hidden: true }));
    }
    for (const question of QUESTIONS) {
      await stage.pace();
      for (const [index, { label, parts }] of question.answers.entries()) {
        const { x = 0, z = 0 } = FIELDS[index] ?? {};
        const at = { x: x - 1.25, y: 0.12, z: z + 0.05, scale: 1.15, hidden: true };
        this.things.set(question.text + label, buildProp(stage, 'antwort', parts, label, at));
      }
    }
    this.hearts = await mergedPool(stage, 'herz', HEART, 7);
    await this.seat(stage, ctx, (index, count) => ({
      x: (index - (count - 1) / 2) * 1.05 + 1.15,
      z: -0.35,
    }));
    this.buildTimer(stage, 6, { y: 0.4, z: -4.6 });
  }

  protected override banner(logic: AntwortLogic) {
    if (logic.phase === 'antworten') return logic.question.text;
    return logic.phase === 'zeigen' && logic.together.length === 0
      ? 'Ganz verschiedene Geschmäcker!'
      : undefined;
  }

  protected show(event: AntwortEvent | { type: 'phase' }, fx: Sdk.MinigameFx, logic: AntwortLogic) {
    if (event.type === 'question') {
      fx.sound(logic.finale ? 'buzz' : 'tick');
      for (const slot of logic.slots) this.send(slot, logic);
    } else if (event.type === 'answers') {
      fx.sound(event.together.length > 0 ? 'coin' : 'lose', { volume: 0.6 });
      for (const [index, id] of ANSWERS.entries()) {
        const here = logic.slots.filter((slot) => logic.shown.get(slot) === id);
        this.gather(here, index, logic);
        if (!here.some((slot) => event.together.includes(slot))) continue;
        const { x = 0, z = 0 } = FIELDS[index] ?? {};
        fx.burst('confetti', { x, y: 1.4, z });
      }
    }
  }

  private gather(here: readonly Slot[], field: number, logic: AntwortLogic): void {
    const { x = 0, z = 0 } = FIELDS[field] ?? {};
    for (const [n, slot] of here.entries()) {
      this.send(slot, logic, { x: x + 0.1 + n * 0.62, z: z - 0.35 + (n % 2) * 0.6 });
    }
  }

  protected sync(dt: number, logic: AntwortLogic): void {
    const { question, hearts, shown } = logic;
    this.hearts?.recycle();
    let key = 0;
    for (const other of QUESTIONS) {
      for (const { label } of other.answers) {
        this.things.get(other.text + label)?.setEnabled(logic.round >= 0 && other === question);
      }
    }
    for (const [index, id] of ANSWERS.entries()) {
      const { x = 0, z = 0 } = FIELDS[index] ?? {};
      for (let n = 0; n < (hearts[index] ?? 0); n++) {
        this.hearts?.acquire(key++).position.set(x + 0.4 + n * 0.62, 0.15, z + 0.72);
      }
      this.glows[index]?.setEnabled(logic.together.some((slot) => shown.get(slot) === id));
    }
    for (const slot of logic.slots) this.stand(slot, logic, dt);
    this.hearts?.sweep();
    this.syncTimer(logic);
  }
}

export const gleicheAntwort: Sdk.MinigameModule = {
  info: INFO,
  create: () => new GleicheAntwort(),
};
