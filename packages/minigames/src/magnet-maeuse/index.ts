/**
 * Magnet-Mäuse (MG-005) – Ansicht: Spielzimmerboden mit Bande und Verfolger-Kamera. Jede Figur
 * reitet auf einer Robotermaus in ihrer Farbe mit rotem Hufeisenmagnet; gesammelte Schrauben
 * kleben rund um die Maus, das Umpolen zeigt eine blaue Stoßwelle.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  NodePool,
  SLOT_COLOR,
  SlotFigure,
  buildArena,
  buildProp,
  createCamera,
  type KitCamera,
  type MinigameStage,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { MagnetBot } from './bot.ts';
import { MAGNET_MAEUSE_INFO as INFO } from './info.ts';
import {
  MAGNET_RULES as R,
  MagnetLogic,
  type MagnetEvent,
  type Mouse,
  type Screw,
} from './logic.ts';

const ARENA = arenaLayout({ form: 'eckig', halfX: R.halfX + 0.5, halfZ: R.halfZ + 0.5 });
const STEEL = { finish: 'metall' } as const;
const RED = { finish: 'lack', emissive: 0.1 } as const;

const MOUSE: readonly PropPart[] = [
  ['ball', [1.05, 0.7, 1.35], SLOT_COLOR, [0, 0.38, 0], { finish: 'lack', detail: 16 }],
  ['cyl', [0.42, 0.42, 0.08], '#ffc9d6', [-0.4, 0.75, 0.3], { rot: [Math.PI / 2] }],
  ['cyl', [0.42, 0.42, 0.08], '#ffc9d6', [0.4, 0.75, 0.3], { rot: [Math.PI / 2] }],
  ['cyl', [0.3, 0.3, 1.2], '#3b3b44', [0, 0.16, 0.25], { rot: [0, 0, Math.PI / 2] }],
  ['cyl', [0.3, 0.3, 1.2], '#3b3b44', [0, 0.16, -0.35], { rot: [0, 0, Math.PI / 2] }],
  ['cyl', [0.07, 0.03, 0.9], '#5b6470', [0, 0.4, -1], { rot: [-Math.PI / 2 + 0.3] }],
  // Hufeisenmagnet vorn: roter Bügel, zwei blanke Enden.
  ['box', [0.95, 0.22, 0.22], '#e0233d', [0, 0.4, 0.68], RED],
  ['box', [0.22, 0.22, 0.4], '#e0233d', [-0.37, 0.4, 0.88], RED],
  ['box', [0.22, 0.22, 0.4], '#e0233d', [0.37, 0.4, 0.88], RED],
  ['box', [0.24, 0.24, 0.14], '#f0f4f8', [-0.37, 0.4, 1.1], STEEL],
  ['box', [0.24, 0.24, 0.14], '#f0f4f8', [0.37, 0.4, 1.1], STEEL],
];
const SCREW: readonly PropPart[] = [
  ['cyl', [0.34, 0.34, 0.12], '#aeb8c4', [0, 0, 0.18], { ...STEEL, detail: 6, rot: [Math.PI / 2] }],
  [
    'cyl',
    [0.13, 0.13, 0.42],
    '#ffcf5a',
    [0, 0, -0.06],
    { ...STEEL, detail: 8, rot: [Math.PI / 2] },
  ],
];
const WAVE: readonly PropPart[] = [
  ['ring', [2, 0.1], '#4dabf7', [0, 0.35, 0], { emissive: 0.8, detail: 40 }],
  ['disc', [2], '#4dabf7', [0, 0.05, 0], { emissive: 0.5, alpha: 0.25, detail: 40 }],
];
/** Schrauben je Ring um die Maus. */
const PER_RING = 8;

class MagnetMaeuse extends KitMinigame<MagnetLogic, MagnetEvent> {
  private camera: KitCamera | null = null;
  private readonly rides = new Map<Slot, { mouse: TransformNode; wave: TransformNode }>();
  private screws: NodePool<TransformNode> | null = null;

  constructor() {
    super(INFO, 'magnet', MagnetLogic, MagnetBot);
  }

  protected async build(stage: MinigameStage, _logic: MagnetLogic, ctx: Sdk.MinigameContext) {
    this.camera = createCamera(stage, 'verfolger', ARENA, { zoom: 0.95 });
    await buildArena(stage, ARENA, { ort: 'spielzimmer', kulisse: true });
    this.screws = new NodePool(() => buildProp(stage, 'schraube', SCREW, stage.count));
    await this.screws.warm(stage, 36);
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      this.figures.set(slot, await SlotFigure.create(stage, player, { badgeHeight: 2.1 }));
      this.rides.set(slot, {
        mouse: buildProp(stage, 'robotermaus', MOUSE, slot, { slotColor }),
        wave: buildProp(stage, 'stosswelle', WAVE, slot, { hidden: true }),
      });
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: MagnetLogic): null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    if (input.type === 'press' && input.button === 'a' && this.ctx) {
      for (const event of logic.pulse(slot)) this.onEvent(event, this.ctx.fx);
    }
    return null;
  }

  protected override status(slot: Slot, logic: MagnetLogic) {
    const mouse = logic.mouse(slot);
    if (!mouse) return undefined;
    if (logic.clock.time < mouse.dazedUntil) return 'entmagnetisiert';
    return logic.clock.time < mouse.pulseReadyAt ? 'lädt …' : 'Stoß bereit';
  }

  protected override banner(logic: MagnetLogic) {
    return logic.clock.finale ? 'Schraubenregen!' : undefined;
  }

  protected onEvent(event: MagnetEvent, fx: Sdk.MinigameFx): void {
    if (event.type === 'finale') fx.sound('buzz');
    else if (event.type === 'stick') fx.sound('tick', { volume: 0.5, pitch: 1.6 });
    else if (event.type === 'pulse') {
      fx.sound('whoosh', { pitch: event.hit > 0 ? 0.8 : 1.2 });
      if (event.hit > 0) fx.shake(0.2);
    } else {
      fx.sound('hit');
      fx.burst('impact', { x: event.who.x, y: 0.8, z: event.who.z }, '#aeb8c4');
    }
  }

  protected sync(dt: number, logic: MagnetLogic): void {
    const now = logic.clock.time;
    for (const mouse of logic.mice) {
      const { slot, x, z, heading } = mouse;
      const ride = this.rides.get(slot);
      const speed = Math.hypot(mouse.vx, mouse.vz);
      const bob = speed > 0.5 ? Math.abs(Math.sin(now * 14 + slot)) * 0.05 : 0;
      ride?.mouse.position.set(x, bob, z);
      if (ride) ride.mouse.rotation.y = heading;
      const figure = this.figures.get(slot);
      figure?.place(
        x - Math.sin(heading) * 0.15,
        z - Math.cos(heading) * 0.15,
        heading,
        0.62 + bob,
      );
      figure?.show({ stunned: now < mouse.dazedUntil, moving: false }, dt, this.over);
      const since = 1 - (mouse.pulseUntil - now) / R.pulseS;
      ride?.wave.setEnabled(since < 1 && !this.over);
      ride?.wave.position.set(x, 0, z);
      ride?.wave.scaling.setAll(Math.max(0.1, Math.min(1, since * 2.5) * R.pulseRadius));
    }
    for (const screw of logic.screws) this.syncScrew(screw, logic, now);
    this.camera?.follow(logic.mice, dt);
  }

  /** Frei: liegt und rollt am Boden. Geklebt: Kranz um die Maus, volle Ringe wachsen nach oben. */
  private syncScrew(screw: Screw, logic: MagnetLogic, now: number): void {
    const node = this.screws?.acquire(screw.id);
    if (!node) return;
    const mouse: Mouse | undefined = screw.owner ? logic.mouse(screw.owner) : undefined;
    if (!mouse) {
      const drop = Math.max(0, 0.35 - (now - screw.freeSince)) * 12;
      node.position.set(screw.x, 0.18 + (now > 0 ? drop : 0), screw.z);
      node.rotation.set(0, screw.id + screw.x + screw.z, 0);
      return;
    }
    const ring = Math.floor(screw.seat / PER_RING);
    const a = ((screw.seat + ring * 0.5) / PER_RING) * Math.PI * 2 + mouse.heading;
    const reach = 0.72 - ring * 0.08;
    node.position.set(
      mouse.x + Math.sin(a) * reach,
      0.35 + ring * 0.25,
      mouse.z + Math.cos(a) * reach,
    );
    node.rotation.set(-0.5, a + Math.PI, 0);
  }
}

export const magnetMaeuse: Sdk.MinigameModule = {
  info: INFO,
  create: () => new MagnetMaeuse(),
};
