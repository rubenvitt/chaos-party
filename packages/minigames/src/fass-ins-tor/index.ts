/**
 * Fass ins Tor (MG-175) – Ansicht: Waldlichtung von oben, in der Mitte das Fass mit der Delle. Ringe
 * auf dem Fass zeigen, wohin es rollt; Striche am Boden sind Zwischenziele.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildEmblem,
  buildProp,
  createCamera,
  type MinigameStage,
  PairMinigame,
  type PropPart,
  sideColor,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { BarrelBot } from './bot.ts';
import { FASS_INS_TOR_INFO as INFO } from './info.ts';
import { BARREL_RULES as R, BarrelLogic, type BarrelEvent } from './logic.ts';

const GLADE = arenaLayout({ form: 'eckig', halfX: R.halfX, halfZ: R.halfZ });
const MATT = { finish: 'matt', detail: 16 } as const;
const LACK = { finish: 'lack', detail: 28 } as const;
const LYING = [Math.PI / 2, 0, 0];

/** Liegendes Fass, Achse entlang z. */
const BARREL: readonly PropPart[] = [
  ['cyl', [1.16, 1.32, R.half], '#b9763f', [0, 0, R.half / 2], { ...MATT, detail: 28, rot: LYING }],
  [
    'cyl',
    [1.32, 1.16, R.half],
    '#b9763f',
    [0, 0, -R.half / 2],
    { ...MATT, detail: 28, rot: LYING },
  ],
  ...[-0.85, 0.85].map((z): PropPart => {
    return ['cyl', [1.3, 1.3, 0.14], '#5b6473', [0, 0, z], { ...LACK, rot: LYING }];
  }),
  ...[0, 1, 2].map((n): PropPart => {
    const angle = Math.PI / 2 + ((n + 1) * Math.PI) / 2;
    const at = [Math.cos(angle) * 0.64, Math.sin(angle) * 0.64, 0];
    return ['box', [0.12, 0.05, 1.5], '#8a5228', at, { ...MATT, rot: [0, 0, angle - Math.PI / 2] }];
  }),
  // Die Delle: ein dunkler Fleck, der einmal je Umdrehung unten ankommt.
  ['ball', [0.62, 0.16, 0.8], '#4a2a14', [0, 0.62, 0.1], MATT],
  ['ball', [0.36, 0.14, 0.45], '#e8574d', [0, 0.66, 0.1], { ...LACK, emissive: 0.3 }],
];
const goal = (color: string): readonly PropPart[] => [
  ['box', [1.1, 0.05, R.goalHalf * 2], '#fff6dc', [0.3, 0.03, 0], MATT],
  ['cyl', [0.24, 0.24, 1.2], color, [-0.2, 0.6, R.goalHalf], LACK],
  ['cyl', [0.24, 0.24, 1.2], color, [-0.2, 0.6, -R.goalHalf], LACK],
  ['ball', [0.38], color, [-0.2, 1.25, R.goalHalf], LACK],
  ['ball', [0.38], color, [-0.2, 1.25, -R.goalHalf], LACK],
];
const MARK: readonly PropPart[] = Array.from({ length: 7 }, (_, n): PropPart => {
  return ['box', [0.12, 0.03, 0.55], '#fff6dc', [0, 0.02, (n - 3) * 1.05], { emissive: 0.3 }];
});
const SHADOW: readonly PropPart[] = [
  ['box', [1.2, 0.02, 2.3], '#2b3142', [0, 0, 0], { alpha: 0.3 }],
];

class FassInsTor extends PairMinigame<BarrelLogic, BarrelEvent> {
  private barrel: TransformNode | null = null;
  private shadow: TransformNode | null = null;

  constructor() {
    super(INFO, 'fass', BarrelLogic, BarrelBot);
  }

  protected async build(stage: MinigameStage, logic: BarrelLogic) {
    createCamera(stage, 'draufsicht', GLADE, { zoom: 0.78 });
    await buildArena(stage, GLADE, { ort: 'wald', kulisse: true });
    for (const side of [0, 1] as const) {
      const out = side === 0 ? -1 : 1;
      const at = { x: out * R.goalX, turn: side === 0 ? Math.PI : 0 };
      buildProp(stage, 'tor', goal(sideColor(side)), side, { ...at, compact: true });
      buildEmblem(stage, side, { x: out * (R.goalX + 0.4), y: 0.07, z: 0, scale: 0.55 });
      for (const [index, x] of R.marks.entries()) {
        buildProp(stage, 'strich', MARK, `${String(side)}-${String(index)}`, {
          x: out * x,
          compact: true,
        });
      }
    }
    this.shadow = buildProp(stage, 'schatten', SHADOW, 0);
    this.barrel = buildProp(stage, 'fass', BARREL, 0, { compact: true });
    await this.addFigures(stage, logic, { ringRadius: 0.5 });
  }

  protected input(slot: Slot, input: MinigameInput, logic: BarrelLogic) {
    return input.type === 'move' ? logic.setStick(slot, input.x, input.y) : null;
  }

  protected override status(slot: Slot, logic: BarrelLogic) {
    const who = logic.pusher(slot);
    if (!who) return undefined;
    if (who.drive < 0.35) return 'außer Puste';
    return who.drive > 0.9 ? 'voller Schwung' : undefined;
  }

  protected onEvent(event: BarrelEvent, fx: Sdk.MinigameFx): void {
    switch (event.type) {
      case 'shove': {
        fx.sound('bump', { volume: 0.5 });
        fx.burst('dust', { ...event.at, y: 0.4 });
        return;
      }
      case 'dent': {
        fx.sound('hit', { volume: 0.4, pitch: 0.6 });
        return;
      }
      case 'mark': {
        fx.sound('coin');
        fx.burst('sparkle', { ...event.at, y: 1 }, sideColor(event.side));
        return;
      }
      case 'goal': {
        fx.sound('score');
        fx.sound('cheer', { volume: 0.6 });
        fx.burst('confetti', { ...event.at, y: 1.2 }, sideColor(event.side));
        fx.shake(0.25);
        return;
      }
      case 'kickoff': {
        fx.sound('go', { volume: 0.4 });
      }
    }
  }

  protected sync(dt: number, logic: BarrelLogic): void {
    const { angle, way, x, z } = logic.barrel;
    const turn = way / R.radius;
    // Die Delle hebt das Fass kurz an.
    const lift = Math.max(0, -Math.cos(turn)) ** 6 * 0.08;
    this.barrel?.position.set(x, R.radius + lift, z);
    this.barrel?.rotation.set(0, angle, -turn);
    this.shadow?.position.set(x, 0.04, z);
    if (this.shadow) this.shadow.rotation.y = angle;
    for (const who of logic.pushers) {
      const state = { stunned: false, dashing: false, moving: logic.moves(who) };
      this.pose(who.slot, who, state, dt);
      const root = this.figures.get(who.slot)?.root;
      if (root) root.rotation.x = who.pushing && !this.over ? 0.3 : 0;
    }
  }
}

export const fassInsTor: Sdk.MinigameModule = {
  info: INFO,
  create: () => new FassInsTor(),
};
