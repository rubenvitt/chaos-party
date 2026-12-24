/**
 * Frisbee-Hund (MG-064) – Ansicht: Wiese von oben, geworfen wird vom unteren Rand. Der eigene Hund
 * trägt Halsband, Fellflecken und Schild in der Slot-Farbe. Die Scheibe zieht eine Spur, an der man
 * die Kurve sieht.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  buildSlotPlate,
  createCamera,
  KitMinigame,
  type MinigameStage,
  type NodePool,
  type PropPart,
  propPool,
  SLOT_COLOR,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { FrisbeeBot } from './bot.ts';
import { FRISBEE_HUND_INFO as INFO } from './info.ts';
import { curvePoints, FrisbeeLogic, type Dog, type FrisbeeEvent, type Player } from './logic.ts';

const MEADOW = arenaLayout({ form: 'eckig', halfX: 7.8, halfZ: 5.9 });
/** z der Logik (0 = Grundlinie) zur Mitte der Wiese. */
const BASE = -5.1;
const TRAIL = 6;
const FUR = '#c98b4f';
const MATT = { finish: 'matt', detail: 12 } as const;
const LACK = { finish: 'lack', detail: 22 } as const;

const DOG: readonly PropPart[] = [
  ['ball', [0.75, 0.66, 1.25], FUR, [0, 0.5, 0], MATT],
  ['ball', [0.66, 0.6, 0.66], FUR, [0, 0.85, 0.7], MATT],
  ['ball', [0.34, 0.26, 0.42], '#f6e3c8', [0, 0.76, 1.02], MATT],
  ['ball', [0.15], '#2b2426', [0, 0.82, 1.22], LACK],
  ['ball', [0.2, 0.5, 0.3], '#6b4428', [-0.36, 0.85, 0.62], MATT],
  ['ball', [0.2, 0.5, 0.3], '#6b4428', [0.36, 0.85, 0.62], MATT],
  ['ring', [0.62, 0.17], SLOT_COLOR, [0, 0.66, 0.42], { ...LACK, rot: [1.1], emissive: 0.3 }],
  ['cyl', [0.24, 0.24, 0.4], '#6b4428', [-0.24, 0.18, 0.36], MATT],
  ['cyl', [0.24, 0.24, 0.4], '#6b4428', [0.24, 0.18, 0.36], MATT],
  ['cyl', [0.24, 0.24, 0.4], '#6b4428', [-0.24, 0.18, -0.38], MATT],
  ['cyl', [0.24, 0.24, 0.4], '#6b4428', [0.24, 0.18, -0.38], MATT],
];
const TAIL: readonly PropPart[] = [
  ['cyl', [0.1, 0.2, 0.7], FUR, [0, 0.2, -0.25], { ...MATT, rot: [-0.9] }],
];
const DISC: readonly PropPart[] = [
  ['cyl', [0.86, 0.96, 0.14], SLOT_COLOR, [0, 0, 0], { ...LACK, emissive: 0.35 }],
  ['ring', [0.94, 0.12], '#ffffff', [0, 0.02, 0], LACK],
  ['cyl', [0.4, 0.4, 0.16], '#ffffff', [0, 0.02, 0], LACK],
];
const DOT: readonly PropPart[] = [
  ['disc', [0.4], SLOT_COLOR, [0, 0, 0], { detail: 14, alpha: 0.75, emissive: 0.6 }],
];
const ARROW: readonly PropPart[] = [
  ['box', [0.24, 0.05, 1.5], SLOT_COLOR, [0, 0, 1.6], { ...LACK, emissive: 0.5 }],
  ['cyl', [0, 0.75, 0.7], SLOT_COLOR, [0, 0, 2.6], { emissive: 0.5, detail: 3, rot: [1.57, 0.52] }],
];
const SAUSAGE: readonly PropPart[] = [
  ['cyl', [0.32, 0.32, 0.7], '#c8472f', [0, 0, 0], { ...LACK, rot: [0, 0, 1.57] }],
  ['ball', [0.34], '#c8472f', [0.36, 0, 0], LACK],
  ['ball', [0.34], '#c8472f', [-0.36, 0, 0], LACK],
];
const TREAT: readonly PropPart[] = [
  ['ring', [1.1, 0.08], '#ffffff', [0, 0, 0], { ...LACK, emissive: 0.5 }],
];

interface Kit {
  readonly dog: TransformNode;
  readonly tail: TransformNode;
  readonly disc: TransformNode;
  readonly arrow: TransformNode;
  readonly dots: readonly TransformNode[];
  /** Letzte Orte der Scheibe für die Spur. */
  path: { x: number; z: number }[];
  sampledAt: number;
}

class FrisbeeHund extends KitMinigame<FrisbeeLogic, FrisbeeEvent> {
  private readonly kits = new Map<Slot, Kit>();
  private sausages: NodePool<TransformNode> | null = null;

  constructor() {
    super(INFO, 'frisbee', FrisbeeLogic, FrisbeeBot);
  }

  protected async build(stage: MinigameStage, _logic: FrisbeeLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'draufsicht', MEADOW, { zoom: 0.84 });
    await buildArena(stage, MEADOW, { ort: 'garten', kulisse: true });
    this.sausages = await propPool(stage, 'wurst', [...SAUSAGE, ...TREAT], 4);
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      await stage.pace();
      const dog = buildProp(stage, 'hund', DOG, slot, { slotColor, scale: 1.25 });
      buildSlotPlate(stage, player, { parent: dog, y: 0.95, z: -0.2, radius: 0.32, flat: true });
      this.kits.set(slot, {
        dog,
        tail: buildProp(stage, 'schwanz', TAIL, slot, { parent: dog, y: 0.6, z: -0.55 }),
        disc: buildProp(stage, 'scheibe', DISC, slot, { slotColor, hidden: true }),
        arrow: buildProp(stage, 'wurfpfeil', ARROW, slot, { slotColor }),
        dots: Array.from({ length: TRAIL }, (_, n) =>
          buildProp(stage, 'flugspur', DOT, slot * 10 + n, { slotColor, hidden: true }),
        ),
        path: [],
        sampledAt: 0,
      });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: FrisbeeLogic) {
    if (input.type === 'move') return logic.setStick(slot, input.x);
    return input.type === 'press' && input.button === 'a' ? logic.press(slot) : null;
  }

  protected override status(slot: Slot, logic: FrisbeeLogic) {
    const disc = logic.player(slot)?.disc;
    const dog = logic.dog(slot);
    if (dog && logic.isEating(dog)) return 'Hund frisst';
    if (!disc) return undefined;
    const points = curvePoints(logic.curveOf(disc));
    return points > 0 ? `Kurve zählt ${String(points)}` : 'zu gerade';
  }

  protected onEvent(event: FrisbeeEvent, fx: Sdk.MinigameFx): void {
    switch (event.type) {
      case 'throw': {
        fx.sound('whoosh', { volume: 0.4, pitch: 1.3 });
        return;
      }
      case 'lost': {
        fx.sound('bump', { volume: 0.25 });
        return;
      }
      case 'catch': {
        const { disc, points, who } = event;
        const color = this.figures.get(who.slot)?.player.color;
        fx.sound('coin', { pitch: 0.8 + points * 0.12 });
        fx.burst(
          points >= 4 ? 'confetti' : 'stars',
          { x: disc.x, y: 1.4, z: disc.z + BASE },
          color,
        );
        return;
      }
      case 'yawn': {
        fx.sound('lose', { volume: 0.25, pitch: 1.3 });
        return;
      }
      case 'sausage': {
        fx.sound('pop', { volume: 0.4, pitch: 0.9 });
        return;
      }
      case 'eat': {
        fx.sound('pop', { volume: 0.4, pitch: 0.6 });
        fx.burst('dust', { x: event.dog.x, y: 0.6, z: event.dog.z + BASE });
      }
    }
  }

  protected sync(dt: number, logic: FrisbeeLogic): void {
    const now = logic.clock.time;
    const live = new Set<number>();
    for (const { id, x, z } of this.over ? [] : logic.sausages) {
      live.add(id);
      this.sausages
        ?.acquire(id)
        .position.set(x, 0.3 + Math.abs(Math.sin(now * 5)) * 0.12, z + BASE);
    }
    this.sausages?.retain(live);
    for (const dog of logic.dogs) this.syncDog(dog, now, logic);
    for (const who of logic.players) this.syncPlayer(who, now, dt);
  }

  private syncDog(dog: Dog, now: number, logic: FrisbeeLogic): void {
    const kit = this.kits.get(dog.owner);
    if (!kit) return;
    const eating = logic.isEating(dog);
    const leap = Math.max(0, 1 - Math.abs(now - dog.leapAt - 0.2) / 0.2);
    const trot = dog.moving ? Math.abs(Math.sin(now * 13)) * 0.14 : 0;
    kit.dog.position.set(dog.x, leap * 1.1 + trot, dog.z + BASE);
    kit.dog.rotation.set(eating ? 0.3 + Math.sin(now * 16) * 0.12 : -leap * 0.4, dog.heading, 0);
    kit.tail.rotation.y = Math.sin(now * (eating ? 22 : 9)) * 0.6;
  }

  private syncPlayer(who: Player, now: number, dt: number): void {
    const kit = this.kits.get(who.slot);
    const figure = this.figures.get(who.slot);
    if (!kit || !figure) return;
    const { disc } = who;
    const flies = disc !== null && !this.over;
    kit.disc.setEnabled(flies);
    kit.arrow.setEnabled(!disc && !this.over);
    kit.arrow.position.set(who.x, 0.12, BASE);
    kit.arrow.rotation.y = who.aim;
    if (disc) {
      kit.disc.position.set(disc.x, 1.1, disc.z + BASE);
      // Neigt sich in die Kurve.
      kit.disc.rotation.z = -who.stickX * 0.45;
      if (now >= kit.sampledAt + 0.09) {
        kit.sampledAt = now;
        kit.path = [{ x: disc.x, z: disc.z }, ...kit.path].slice(0, TRAIL);
      }
    } else kit.path = [];
    for (const [n, dot] of kit.dots.entries()) {
      const at = kit.path[n];
      dot.setEnabled(at !== undefined && flies);
      if (!at) continue;
      dot.position.set(at.x, 0.14, at.z + BASE);
      dot.scaling.setAll(1 - n * 0.12);
    }
    figure.place(who.x, BASE - 0.4, this.over ? Math.PI : who.aim);
    figure.show({ stunned: false, moving: false, dashing: flies && now % 1 < 0.2 }, dt, this.over);
  }
}

export const frisbeeHund: Sdk.MinigameModule = {
  info: INFO,
  create: () => new FrisbeeHund(),
};
