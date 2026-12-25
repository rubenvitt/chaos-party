/**
 * Melonen-Volley (MG-173) – Ansicht: Garten schräg von oben, in der Mitte die Hecke. Ein Ring zeigt,
 * wo die Melone landet, und zieht sich zu. Die Farbe der Melone verrät, wie weich sie schon ist.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arcPosition, arenaLayout, isMoving } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildEmblem,
  buildProp,
  createCamera,
  type MinigameStage,
  PairMinigame,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { VolleyBot } from './bot.ts';
import { MELONEN_VOLLEY_INFO as INFO } from './info.ts';
import { VOLLEY_RULES as R, VolleyLogic, type VolleyEvent } from './logic.ts';

const GARDEN = arenaLayout({ form: 'eckig', halfX: R.halfX, halfZ: R.halfZ });
const MATT = { finish: 'matt', detail: 14 } as const;
const LACK = { finish: 'lack', detail: 24 } as const;

const HEDGE: readonly PropPart[] = [
  ['box', [0.7, 1.1, R.halfZ * 2], '#3f8f46', [0, 0.55, 0], MATT],
  ...Array.from({ length: 9 }, (_, n): PropPart => {
    const z = -R.halfZ + 0.4 + (n * (R.halfZ * 2 - 0.8)) / 8;
    const size = [0.95, 0.7, 0.95];
    return ['ball', size, n % 2 ? '#57a852' : '#4a9a4c', [0, 1.1, z], MATT];
  }),
];
/** Fest, weich und matschig. */
const SKINS = [
  { skin: '#3f9d4b', stripe: '#1f6b34' },
  { skin: '#c9c04a', stripe: '#8f7f22' },
  { skin: '#e8574d', stripe: '#8f1f2c' },
] as const;
const melon = ({ skin, stripe }: (typeof SKINS)[number]): readonly PropPart[] => [
  ['ball', [1.05, 0.95, 1.05], skin, [0, 0, 0], LACK],
  ...[0, 1, 2].map((n): PropPart => {
    const look = { ...LACK, rot: [Math.PI / 2, (n * Math.PI) / 3, 0] };
    return ['ring', [0.98, 0.09], stripe, [0, 0, 0], look];
  }),
];
const SPOT: readonly PropPart[] = [
  ['disc', [1.1], '#2b3142', [0, 0, 0], { alpha: 0.4, detail: 28 }],
  ['ring', [2, 0.09], '#ffffff', [0, 0.02, 0], { emissive: 0.7, detail: 32 }],
];
const CLOSER: readonly PropPart[] = [
  ['ring', [2, 0.14], '#ffc93c', [0, 0.04, 0], { emissive: 0.8, detail: 32 }],
];

class MelonenVolley extends PairMinigame<VolleyLogic, VolleyEvent> {
  private melons: readonly TransformNode[] = [];
  private spot: TransformNode | null = null;
  private closer: TransformNode | null = null;
  private wobbleAt = -9;

  constructor() {
    super(INFO, 'volley', VolleyLogic, VolleyBot);
  }

  protected async build(stage: MinigameStage, logic: VolleyLogic) {
    createCamera(stage, 'schraeg', GARDEN, { zoom: 0.78, targetY: 1.2 });
    await buildArena(stage, GARDEN, { ort: 'garten', kulisse: true });
    buildProp(stage, 'hecke', HEDGE, 0, { compact: true });
    this.melons = SKINS.map((skin, index) =>
      buildProp(stage, 'melone', melon(skin), index, { compact: true, hidden: index > 0 }),
    );
    this.spot = buildProp(stage, 'landepunkt', SPOT, 0);
    this.closer = buildProp(stage, 'landering', CLOSER, 0);
    for (const side of [0, 1] as const) {
      buildEmblem(stage, side, { x: side === 0 ? -R.halfX + 1.1 : R.halfX - 1.1, y: 0.03, z: 0 });
    }
    await this.addFigures(stage, logic, { ringRadius: 0.5 });
  }

  protected input(slot: Slot, input: MinigameInput, logic: VolleyLogic) {
    if (input.type === 'move') return logic.setStick(slot, input.x, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.press(slot) : null;
  }

  protected override banner(logic: VolleyLogic): string {
    return logic.mushy && !logic.resting ? 'Matschig! Nicht mehr schlagen' : logic.sidesText;
  }

  protected onEvent(event: VolleyEvent, fx: Sdk.MinigameFx, logic: VolleyLogic): void {
    if (event.type === 'swing') {
      fx.sound('whoosh', { volume: 0.25 });
      return;
    }
    if ('at' in event) {
      fx.sound('splash');
      fx.burst('splash', { ...event.at, y: 0.7 }, '#e8574d');
      fx.shake(0.25);
      fx.sound('score', { volume: 0.6 });
      return;
    }
    this.wobbleAt = logic.clock.time;
    const at = { x: event.who.x, y: 1.5, z: event.who.z };
    fx.sound('hit', { pitch: event.type === 'smash' ? 0.7 : event.type === 'pass' ? 1.4 : 1.1 });
    fx.burst(event.type === 'smash' ? 'impact' : 'dust', at);
    if (event.type === 'smash') fx.shake(0.12);
  }

  protected sync(dt: number, logic: VolleyLogic): void {
    const now = logic.clock.time;
    const { landsIn, melon: ball, resting } = logic;
    const flown = 1 - landsIn / ball.flyS;
    const soft = ball.hits / ball.firm;
    const look = logic.mushy ? 2 : soft > 0.45 ? 1 : 0;
    const apex = ball.flyS > 1.5 ? 3.4 : 2.1;
    const at = arcPosition({ ...ball.from, y: 1.3 }, ball.to, flown, apex);
    const shows = !resting && !this.over;
    // Weiche Melonen wabbeln nach dem Schlag.
    const wobble = Math.max(0, 0.5 - (now - this.wobbleAt)) * (0.3 + soft);
    const squash = 1 + Math.sin(now * 28) * wobble;
    for (const [index, node] of this.melons.entries()) {
      node.setEnabled(shows && index === look);
      node.position.set(at.x, Math.max(0.5, at.y + 0.4), at.z);
      node.rotation.set(now * 2.4, now * 1.3, 0);
      node.scaling.set(squash, 2 - squash, squash);
    }
    this.spot?.setEnabled(shows);
    this.spot?.position.set(ball.to.x, 0.05, ball.to.z);
    this.closer?.setEnabled(shows && landsIn < 1.2);
    this.closer?.position.set(ball.to.x, 0.05, ball.to.z);
    this.closer?.scaling.setAll(1 + Math.max(0, landsIn - R.smashS) * 1.6);
    for (const who of logic.hitters) {
      const swings = now - who.swingAt < 0.3;
      const state = { stunned: false, dashing: swings, moving: isMoving(who) };
      this.pose(who.slot, who, state, dt);
    }
  }
}

export const melonenVolley: Sdk.MinigameModule = {
  info: INFO,
  create: () => new MelonenVolley(),
};
