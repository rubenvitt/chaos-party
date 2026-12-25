/**
 * Schneewalze (MG-216) – Ansicht: verschneiter Hang schräg von vorn, oben pendeln die Schlitten.
 * Der Ball wächst vor dem Schlitten, eine blasse Bahn darunter zeigt, wie breit und wie weit er
 * malen würde. Gemalte Felder tragen Farbe und Symbol des Slots. Logik in `logic.ts`.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import {
  KitMinigame,
  SLOT_COLOR,
  SlotFigure,
  SlotPools,
  TerritoryView,
  buildArena,
  buildParts,
  buildProp,
  createCamera,
  placeProp,
  propPool,
  type MinigameStage,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { WalzeBot } from './bot.ts';
import { SCHNEEWALZE_INFO as INFO } from './info.ts';
import {
  HANG,
  SLED_Z,
  WALZE_ARENA as ARENA,
  WALZE_RULES as R,
  WalzeLogic,
  type Sled,
  type WalzeEvent,
} from './logic.ts';

const TOP = 0.12;
const SNOW: readonly PropPart[] = [
  ['box', [R.cols + 0.5, 0.12, R.rows + 2.5], '#dbe8ff', [0, TOP - 0.06, 0], { finish: 'matt' }],
  ['box', [R.cols + 0.5, 0.05, 1.3], '#bcd4ef', [0, TOP, SLED_Z], { finish: 'matt' }],
];
const SLED: readonly PropPart[] = [
  ['box', [0.8, 0.12, 1.3], SLOT_COLOR, [0, 0.34, 0], { finish: 'lack' }],
  ...[-0.32, 0.32].map((x): PropPart => {
    return ['box', [0.08, 0.1, 1.6], '#8a5a3c', [x, 0.1, 0.05], { finish: 'matt' }];
  }),
];
/** Schneeball vom Durchmesser 1 mit einem Band in Slot-Farbe (Drehachse x). */
const BALL: readonly PropPart[] = [
  ['ball', [1], '#ffffff', [], { finish: 'matt', detail: 14 }],
  [
    'cyl',
    [1.04, 1.04, 0.3],
    SLOT_COLOR,
    [],
    { finish: 'lack', detail: 20, rot: [0, 0, Math.PI / 2] },
  ],
];
const TRACK: readonly PropPart[] = [
  ['box', [1, 0.02, 1], SLOT_COLOR, [0, 0.07, -0.5], { alpha: 0.35 }],
];
const blend = ([from, to]: readonly [number, number], size: number) => from + (to - from) * size;

class Schneewalze extends KitMinigame<WalzeLogic, WalzeEvent> {
  private slope: TerritoryView | null = null;
  private balls: SlotPools | null = null;
  private readonly sleds = new Map<Slot, TransformNode>();
  private readonly tracks = new Map<Slot, TransformNode>();
  private readonly held = new Map<Slot, TransformNode>();

  constructor() {
    super(INFO, 'walze', WalzeLogic, WalzeBot);
  }

  protected async build(stage: MinigameStage, logic: WalzeLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', ARENA, { zoom: 0.9, targetY: 0.4 });
    await buildArena(stage, ARENA, { ort: 'wald', kulisse: true });
    buildParts(stage, stage.node('hang', 'hang', 0), SNOW, 'hang', 0);
    const { players } = ctx;
    const cells = HANG.where(() => true).map((cell) => HANG.center(cell));
    this.slope = await TerritoryView.create(stage, { role: 'bahn', cells, players, y: TOP + 0.03 });
    this.balls = await SlotPools.create(players, ({ color: slotColor }) =>
      propPool(stage, 'schneeball', BALL, 2, { slotColor }),
    );
    for (const [key, { x, z }] of logic.stumps.entries()) {
      placeProp(stage, 'baumstumpf', { role: 'baumstumpf', key, x, y: TOP, z, turn: key });
    }
    for (const player of players) {
      const { slot, color: slotColor } = player;
      await stage.pace();
      this.sleds.set(slot, buildProp(stage, 'schlitten', SLED, slot, { slotColor }));
      this.tracks.set(
        slot,
        buildProp(stage, 'bahnprobe', TRACK, slot, { slotColor, hidden: true }),
      );
      this.held.set(slot, buildProp(stage, 'rohball', BALL, slot, { slotColor, hidden: true }));
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: WalzeLogic): WalzeEvent | null {
    if (input.type !== 'press' && input.type !== 'release') return null;
    return input.button === 'a' ? logic.hold(slot, input.type === 'press') : null;
  }

  protected override status(slot: Slot, logic: WalzeLogic) {
    const sled = logic.sled(slot);
    if (!sled) return undefined;
    if (logic.clock.time < sled.readyAt) return 'braucht Schnee';
    return logic.charge(sled) >= 1 ? 'Ball ist voll' : undefined;
  }

  protected onEvent(event: WalzeEvent, fx: Sdk.MinigameFx): void {
    if (event.type === 'grow') {
      fx.sound('tick', { volume: 0.4 });
      return;
    }
    const { x, z, size, slot } = event.ball;
    if (event.type === 'roll') {
      fx.sound('whoosh', { volume: 0.4 + size * 0.3, pitch: 1.4 - size * 0.6 });
      return;
    }
    const at = { x, y: TOP + 0.5, z };
    if (event.burst) {
      fx.sound('splash');
      fx.burst('splash', at, this.figures.get(slot)?.player.color);
      fx.shake(0.1 + size * 0.15);
    } else {
      fx.sound('bump', { volume: 0.3 });
      fx.burst('dust', at, '#ffffff');
    }
  }

  protected sync(dt: number, logic: WalzeLogic): void {
    this.slope?.sync(logic.slope.owners);
    this.balls?.recycle();
    for (const { slot, id, x, z, radius } of logic.balls) {
      const ball = this.balls?.acquire(slot, id);
      ball?.position.set(x, TOP + radius, z);
      ball?.scaling.setAll(radius * 2);
      // Rollt ohne zu rutschen: Drehwinkel = Weg durch Radius.
      if (ball) ball.rotation.x = (z - R.rows / 2) / radius;
    }
    this.balls?.sweep();
    for (const sled of logic.sleds) this.syncSled(sled, logic, dt);
  }

  private syncSled(sled: Sled, logic: WalzeLogic, dt: number): void {
    const { slot, x, heading, holdFrom } = sled;
    const node = this.sleds.get(slot);
    node?.position.set(x, TOP, SLED_Z);
    if (node) node.rotation.y = heading;
    const holds = holdFrom !== null && !this.over;
    const size = logic.charge(sled);
    const radius = blend(R.radius, size);
    const ball = this.held.get(slot);
    ball?.setEnabled(holds);
    ball?.position.set(x, TOP + radius * 0.8, SLED_Z - 0.6 - radius);
    ball?.scaling.setAll(radius * 1.6);
    const track = this.tracks.get(slot);
    track?.setEnabled(holds);
    track?.position.set(x, TOP, R.rows / 2);
    track?.scaling.set(radius * 2, 1, Math.min(R.rows, blend(R.reach, size)));
    const figure = this.figures.get(slot);
    figure?.place(x, SLED_Z, holds ? Math.PI : heading, TOP + 0.4);
    figure?.show({ stunned: false, moving: false, dashing: holds }, dt, this.over);
  }
}

export const schneewalze: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Schneewalze(),
};
