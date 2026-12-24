/**
 * Kegelkugel-Allee (MG-012) – Ansicht: eine Holzbahn im Garten, Blick die Bahn hinauf. Kleine
 * blaue Kugeln (drüberspringen) und große rote (umlaufen) rollen auf die Figuren zu. Wer keine
 * Herzen mehr hat, sitzt neben der Bahn.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, heartsText, hopHeight, walkerFigureState } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  SlotFigure,
  buildArena,
  buildParts,
  createCamera,
  propPool,
  type MinigameStage,
  type NodePool,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { KegelBot } from './bot.ts';
import { KEGELKUGEL_ALLEE_INFO as INFO } from './info.ts';
import { KEGEL_RULES as R, KegelLogic, type Ball, type KegelEvent, type Pin } from './logic.ts';

/** Die Bahn liegt mittig um z = 0 und reicht vor die Kamera; gespielt wird vorn. */
const ARENA = arenaLayout({ form: 'eckig', halfX: R.halfX + 0.6, halfZ: R.startZ });
const RED = '#e0233d';
const BLUE = '#2f7be0';
const MATT = { finish: 'matt', detail: 12 } as const;

const PLANKS: readonly PropPart[] = [
  ...Array.from({ length: 8 }, (_, n): PropPart => {
    const width = (R.halfX * 2 + 1.2) / 8;
    const color = n % 2 === 0 ? '#e9b872' : '#dfa65c';
    return ['box', [width, 0.04, R.startZ * 2], color, [(n - 3.5) * width, 0.01, 0], MATT];
  }),
  // Ziellinien vor und hinter dem Spielfeld.
  ...[-1, 1].map((side): PropPart => {
    return ['box', [R.halfX * 2 + 1.2, 0.02, 0.14], '#ffffff', [0, 0.045, side * (R.halfZ + 0.5)]];
  }),
  // Pfeile wie auf einer echten Bahn.
  ...[-2, -1, 0, 1, 2].map((n): PropPart => {
    const at = [n * 1.5, 0.04, 6.2 - Math.abs(n) * 0.5];
    return ['cyl', [0.6, 0.6, 0.02], '#b8562f', at, { detail: 3, rot: [0, Math.PI / 6] }];
  }),
  // Tor am Ende, aus dem die Kugeln kommen.
  ['box', [R.halfX * 2 + 1.6, 0.9, 0.5], RED, [0, 3.6, R.startZ], { finish: 'lack' }],
  ['box', [0.5, 3.6, 0.5], '#ffffff', [-R.halfX - 0.75, 1.8, R.startZ], { finish: 'lack' }],
  ['box', [0.5, 3.6, 0.5], '#ffffff', [R.halfX + 0.75, 1.8, R.startZ], { finish: 'lack' }],
  ...[-2, -1, 0, 1, 2].flatMap((n): PropPart[] => pin(n * 1.7, 3.95, R.startZ)),
  // Kegel als Zuschauer am Rand.
  ...[2, 5, 8, 11].flatMap((z): PropPart[] => [
    ...pin(-R.halfX - 1.7, -0.25, z),
    ...pin(R.halfX + 1.7, -0.25, z),
  ]),
];

/** Ein Kegel: Bauch, Hals, Kopf, zwei rote Streifen. */
function pin(x: number, y: number, z: number): PropPart[] {
  return [
    ['ball', [0.62, 1.1, 0.62], '#fffaf0', [x, y + 0.55, z], { finish: 'lack', detail: 12 }],
    ['cyl', [0.26, 0.4, 0.5], '#fffaf0', [x, y + 1.15, z], { finish: 'lack', detail: 14 }],
    ['ring', [0.32, 0.08], RED, [x, y + 1.15, z], { detail: 14 }],
    ['ball', [0.36], '#fffaf0', [x, y + 1.5, z], { finish: 'lack', detail: 10 }],
  ];
}

/** Kugel mit Radius 1 (wird skaliert): Streifen und Fingerlöcher zeigen, dass sie rollt. */
const ball = (color: string, stripe: string): readonly PropPart[] => [
  ['ball', [2], color, [], { finish: 'lack', detail: 20 }],
  ['ring', [1.96, 0.16], stripe, [], { rot: [0, 0, Math.PI / 2], detail: 28 }],
  ...[-0.22, 0.22, 0].map((x, n): PropPart => {
    const at = [x, 0.93, n === 2 ? -0.24 : 0.14];
    return ['cyl', [0.24, 0.24, 0.12], '#1d1410', at, { detail: 10 }];
  }),
];
/** Schatten unter der Kugel, dazu bei großen ein roter Rand: „nicht springen“. */
const TRACK: readonly PropPart[] = [
  ['disc', [2], '#4a2a12', [0, 0.06, 0], { alpha: 0.4, detail: 28 }],
];

class KegelkugelAllee extends KitMinigame<KegelLogic, KegelEvent> {
  private pools: Record<'small' | 'big' | 'track', NodePool<TransformNode>> | null = null;

  constructor() {
    super(INFO, 'kegel', KegelLogic, KegelBot);
  }

  protected async build(stage: MinigameStage, _logic: KegelLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', ARENA, {
      position: { x: 0, y: 8.6, z: -11.4 },
      target: { x: 0, y: 0.4, z: 2.2 },
    });
    await buildArena(stage, ARENA, { ort: 'garten', kulisse: true });
    buildParts(stage, stage.node('bahn'), PLANKS, 'bahn', 0);
    await stage.pace();
    this.pools = {
      small: await propPool(stage, 'kegelkugel', ball(BLUE, '#bfe0ff'), 5),
      big: await propPool(stage, 'riesenkugel', ball(RED, '#ffd0a8'), 4),
      track: await propPool(stage, 'kugelschatten', TRACK, 8),
    };
    for (const player of ctx.players) {
      this.figures.set(player.slot, await SlotFigure.create(stage, player, { ringRadius: 0.5 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: KegelLogic): KegelEvent | null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.hop(slot) : null;
  }

  protected override status(slot: Slot, logic: KegelLogic) {
    const who = logic.pin(slot);
    return !who || who.hearts <= 0 ? 'raus' : heartsText(who);
  }

  protected override banner(logic: KegelLogic) {
    return logic.clock.finale ? 'Alle Kugeln los!' : undefined;
  }

  protected onEvent(event: KegelEvent, fx: Sdk.MinigameFx): void {
    switch (event.type) {
      case 'finale': {
        fx.sound('buzz');
        return;
      }
      case 'hop': {
        fx.sound('whoosh', { volume: 0.4, pitch: 1.3 });
        return;
      }
      case 'roll': {
        fx.sound('bump', { volume: event.ball.big ? 0.5 : 0.25, pitch: event.ball.big ? 0.6 : 1 });
        return;
      }
      case 'jumped': {
        fx.sound('coin');
        fx.burst('sparkle', { x: event.pin.x, y: 1.4, z: event.pin.z });
        return;
      }
      case 'hit': {
        fx.sound(event.pin.hearts > 0 ? 'hit' : 'lose');
        fx.burst('stars', { x: event.pin.x, y: 1, z: event.pin.z });
        fx.shake(event.ball.big ? 0.35 : 0.2);
        return;
      }
      case 'gone': {
        this.pools?.[event.ball.big ? 'big' : 'small'].release(event.ball.id);
        this.pools?.track.release(event.ball.id);
      }
    }
  }

  protected sync(dt: number, logic: KegelLogic): void {
    for (const ball of logic.balls) this.syncBall(ball);
    for (const who of logic.pins) this.syncPin(who, logic, dt);
  }

  private syncBall({ id, big, radius, x, z }: Ball): void {
    const node = this.pools?.[big ? 'big' : 'small'].acquire(id);
    node?.position.set(x, radius, z);
    node?.scaling.setAll(radius);
    // Rollt nach vorn (−z): Winkel = Weg durch Radius.
    if (node) node.rotation.x = z / radius;
    const track = this.pools?.track.acquire(id);
    track?.position.set(x, 0, z);
    track?.scaling.setAll(radius * 0.9);
  }

  private syncPin(who: Pin, logic: KegelLogic, dt: number): void {
    const now = logic.clock.time;
    const figure = this.figures.get(who.slot);
    if (who.hearts <= 0) {
      // Neben der Bahn, jede Figur an ihrer Seite.
      const side = who.slot % 2 === 0 ? 1 : -1;
      figure?.place(side * (R.halfX + 1.6), who.slot > 2 ? 0.6 : -1.2, -side * 1.2);
      figure?.show({ stunned: false, moving: false }, dt, true);
      if (!this.over) figure?.anim.play('sad');
      return;
    }
    figure?.place(who.x, who.z, who.heading, hopHeight(who, now, R.hopHeight));
    figure?.show(walkerFigureState(who, now), dt, this.over);
  }
}

export const kegelkugelAllee: Sdk.MinigameModule = {
  info: INFO,
  create: () => new KegelkugelAllee(),
};
