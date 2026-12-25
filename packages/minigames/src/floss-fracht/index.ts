/**
 * Floß-Fracht (MG-215) – Ansicht: ein rundes Floß auf dem Teich, jeder steht an seiner Ecke und
 * stapelt dort Steine oder Federn. Die nächste Welle rollt schon sichtbar auf ihre Ecke zu. Beim
 * Kippen neigt sich das Floß, und was zu schwer ist, geht baden.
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
import { FlossBot } from './bot.ts';
import { FLOSS_FRACHT_INFO as INFO } from './info.ts';
import { FlossLogic, type FlossEvent } from './logic.ts';

const POND = arenaLayout({ form: 'rund', radius: 6.6 });
const MATT = { finish: 'matt', detail: 18 } as const;
const LACK = { finish: 'lack', detail: 14 } as const;
const DECK_Y = 0.75;
const RADIUS = 2.7;
/** Neigung je Stein Schieflage (Radiant), höchstens `MOST`. */
const LEAN = 0.075;
const MOST = 0.26;

const WATER: readonly PropPart[] = [
  ['cyl', [13.2, 13.2, 0.1], '#3b9fd8', [0, 0.06, 0], { finish: 'lack', detail: 40 }],
  ['ring', [8.6, 0.07], '#bfe8ff', [0, 0.12, 0], { finish: 'lack', detail: 40 }],
];
const RAFT: readonly PropPart[] = [
  ...[-3, -2, -1, 0, 1, 2, 3].map((n): PropPart => {
    const long = 2 * Math.sqrt(16 - n * n);
    return [
      'cyl',
      [0.86, 0.86, long],
      n % 2 ? '#b07a45' : '#c98b4f',
      [n * 0.98, -0.42, 0],
      { ...MATT, rot: [Math.PI / 2] },
    ];
  }),
  ['box', [6.6, 0.1, 0.4], '#8a5a3c', [0, 0.02, 1.3], MATT],
  ['box', [6.6, 0.1, 0.4], '#8a5a3c', [0, 0.02, -1.3], MATT],
  ['cyl', [0.18, 0.2, 2.8], '#8a5a3c', [0, 1.4, 0], MATT],
  ['box', [1.3, 0.8, 0.06], '#ffd43b', [0.68, 2.3, 0], LACK],
];
const STONE: readonly PropPart[] = [
  ['ball', [0.78, 0.56, 0.7], '#7d8799', [0, 0.28, 0], MATT],
  ['ball', [0.44, 0.34, 0.4], '#7d8799', [0.18, 0.44, -0.1], MATT],
];
const FEATHER: readonly PropPart[] = [
  ['ball', [0.24, 0.07, 0.85], '#ffffff', [0, 0.1, 0], LACK],
  ['ball', [0.4, 0.06, 0.6], '#ffffff', [0, 0.1, 0.05], LACK],
];
const WAVE: readonly PropPart[] = [
  ['ball', [3.2, 1.1, 0.8], '#1c86c9', [0, 0.3, 0], LACK],
  ['ball', [2.6, 0.45, 0.6], '#ffffff', [0, 0.78, 0.05], LACK],
];

class FlossFracht extends VoteMinigame<'laden' | 'kippen', FlossEvent, FlossLogic> {
  private raft: TransformNode | null = null;
  private wave: TransformNode | null = null;
  private stones: NodePool<TransformNode> | null = null;
  private feathers: NodePool<TransformNode> | null = null;
  private lean = { x: 0, z: 0 };

  constructor() {
    super(INFO, 'fracht', FlossLogic, FlossBot);
  }

  protected async build(stage: MinigameStage, logic: FlossLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', POND, { zoom: 0.72, targetY: 0.7 });
    await buildArena(stage, POND, { ort: 'teich', kulisse: true });
    buildProp(stage, 'wasser', WATER, 0);
    this.raft = buildProp(stage, 'frachtfloss', RAFT, 0, { y: DECK_Y });
    this.wave = buildProp(stage, 'welle', WAVE, 0, { hidden: true });
    this.stones = await mergedPool(stage, 'stein', STONE, ctx.players.length * 2);
    this.feathers = await mergedPool(stage, 'feder', FEATHER, ctx.players.length * 2);
    await this.seat(stage, ctx, (index) => {
      const corner = logic.corner(ctx.players[index]?.slot ?? 1);
      return { x: corner.x * RADIUS, y: DECK_Y, z: corner.z * RADIUS };
    });
    this.buildTimer(stage, 5, { y: 0.4, z: -6.2 });
  }

  protected override banner(logic: FlossLogic) {
    if (logic.phase === 'laden') {
      return `Steine an Bord: ${String(logic.aboard())} von ${String(logic.capacity)}`;
    }
    if (logic.phase !== 'kippen') return undefined;
    if (logic.wet.length > 0) return 'Zu schwer! Fracht über Bord!';
    return logic.beforeHarbour ? 'Hafen! Alles wird gezählt.' : 'Das Floß hält.';
  }

  protected override status(slot: Slot, logic: FlossLogic) {
    if (logic.phase === 'kippen' && logic.wet.includes(slot)) return 'Fracht weg';
    if (logic.asking && logic.hasChosen(slot)) return 'gewählt ✓';
    const value = logic.value(slot);
    return value > 0 ? `lädt ${String(value)}` : undefined;
  }

  protected show(event: FlossEvent | { type: 'phase' }, fx: Sdk.MinigameFx, logic: FlossLogic) {
    if (event.type === 'wave') fx.sound('tick');
    else if (event.type === 'splash') {
      fx.sound('splash');
      fx.shake(0.12);
      for (const slot of event.slots) {
        const { x, z } = logic.corner(slot);
        fx.burst('splash', { x: x * 4.2, y: 0.6, z: z * 4.2 }, '#bfe8ff');
      }
    } else if (event.type === 'harbour') {
      fx.sound('coin');
      for (const slot of logic.slots) {
        const { x, z } = this.spotOf(slot, logic);
        if (logic.value(slot) > 0) fx.burst('confetti', { x, y: 2, z });
      }
    } else if (event.type === 'steady') fx.sound('bump', { volume: 0.4 });
  }

  protected sync(dt: number, logic: FlossLogic): void {
    const now = logic.clock.time;
    const pace = dt === 0 ? 1 : Math.min(1, dt * 5);
    const goal = (value: number) => Math.max(-MOST, Math.min(MOST, value * LEAN));
    this.lean.x += (goal(logic.tilt.x) - this.lean.x) * pace;
    this.lean.z += (goal(logic.tilt.z) - this.lean.z) * pace;
    const { lean } = this;
    this.raft?.position.set(0, DECK_Y + Math.sin(now * 1.6) * 0.04, 0);
    this.raft?.rotation.set(-lean.z, 0, lean.x);
    const deck = (x: number, z: number) =>
      DECK_Y + Math.sin(now * 1.6) * 0.04 - x * lean.x - z * lean.z;
    const { wave } = logic;
    this.wave?.setEnabled(wave !== null);
    if (wave !== null) {
      const { x, z } = logic.corner(wave);
      const far = logic.asking ? 5.9 - (1 - logic.leftShare) * 0.7 : 4.6;
      this.wave?.position.set(x * far, 0, z * far);
      if (this.wave) this.wave.rotation.y = Math.atan2(x, z);
    }
    this.stones?.recycle();
    this.feathers?.recycle();
    for (const slot of logic.slots) {
      const { x, z } = this.homes.get(slot) ?? { x: 0, z: 0 };
      for (const [n, cargo] of (logic.loads.get(slot) ?? []).entries()) {
        const at = { x: x * 0.72 + (n - 0.5) * 0.8, z: z * 0.72 - 0.55 };
        const pool = cargo === 'stein' ? this.stones : this.feathers;
        pool?.acquire(slot * 10 + n).position.set(at.x, deck(at.x, at.z), at.z);
      }
      this.stand(slot, logic, dt, { stunned: logic.wet.includes(slot) });
      const figure = this.figures.get(slot);
      figure?.place(x, z, Math.PI, deck(x, z));
    }
    this.stones?.sweep();
    this.feathers?.sweep();
    this.syncTimer(logic);
  }
}

export const flossFracht: Sdk.MinigameModule = {
  info: INFO,
  create: () => new FlossFracht(),
};
