/**
 * Papierflieger-Post (MG-068) – Ansicht: Garten von oben, hinten rollt ein endloser Spielzeugzug
 * mit Briefkästen vorbei. Punkte auf dem Dach zeigen den Wert, Windsack und Striche den Wind.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  KitMinigame,
  type MinigameStage,
  NodePool,
  type PropPart,
  SLOT_COLOR,
  SlotFigure,
  WindView,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { PostBot } from './bot.ts';
import { PAPIERFLIEGER_POST_INFO as INFO } from './info.ts';
import { POST_RULES as R, PostLogic, type Letterbox, type PostEvent } from './logic.ts';

const LAWN = arenaLayout({ form: 'eckig', halfX: 8.4, halfZ: 5.4 });
const BASE = -4.6;
const TRACK_Z = R.trackZ + BASE;
const MOST = Math.max(...R.values);
const MATT = { finish: 'matt', detail: 12 } as const;
const LACK = { finish: 'lack', detail: 16 } as const;
const WAGONS = ['#ff8a5c', '#5fb8e8', '#8fd16a', '#c3a4f5'] as const;

const TRACK: readonly PropPart[] = [
  ['box', [19, 0.05, 1.9], '#c9a26b', [0, 0.04, TRACK_Z + 0.35], MATT],
  ['box', [19, 0.1, 0.12], '#9aa3ad', [0, 0.1, TRACK_Z - 0.15], { ...LACK, finish: 'metall' }],
  ['box', [19, 0.1, 0.12], '#9aa3ad', [0, 0.1, TRACK_Z + 0.85], { ...LACK, finish: 'metall' }],
];
/** Wagen mit Briefkasten; der Schlitz zeigt nach vorn. */
const wagon = (color: string): readonly PropPart[] => [
  ['box', [2.3, 0.5, 1.3], color, [0, 0.45, 0.35], LACK],
  ['box', [0.5, 0.2, 0.2], '#5b6470', [1.35, 0.35, 0.35], MATT],
  ['box', [1.24, 0.95, 0.9], '#ffd43b', [0, 1.1, 0.1], LACK],
  ['box', [0.84, 0.16, 0.08], '#2b2426', [0, 1.2, -0.37], MATT],
];
const PIP: readonly PropPart[] = [
  ['ball', [0.3, 0.16, 0.3], '#e0233d', [0, 0, 0], { ...LACK, detail: 8, emissive: 0.3 }],
];
const LID: readonly PropPart[] = [
  ['box', [1.3, 0.14, 0.96], '#7d8794', [0, 0, 0], LACK],
  ['box', [1.1, 0.1, 0.24], '#ffffff', [0, 0.08, 0], { ...LACK, rot: [0, 0.7] }],
  ['box', [1.1, 0.1, 0.24], '#ffffff', [0, 0.08, 0], { ...LACK, rot: [0, -0.7] }],
];
/** Papierflieger, Spitze nach +z. */
const PLANE: readonly PropPart[] = [
  ['cyl', [0, 1.15, 0.06], '#ffffff', [0, 0, 0], { detail: 3, rot: [0, -1.57], emissive: 0.35 }],
  ['box', [0.16, 0.3, 1.1], SLOT_COLOR, [0, -0.08, 0], { ...LACK, emissive: 0.4 }],
  ['box', [0.8, 0.07, 0.24], SLOT_COLOR, [0, 0.04, -0.3], { ...LACK, emissive: 0.4 }],
];
const ARROW: readonly PropPart[] = [
  ['box', [0.22, 0.05, 1.5], SLOT_COLOR, [0, 0, 1.5], { ...LACK, emissive: 0.5 }],
  ['cyl', [0, 0.75, 0.7], SLOT_COLOR, [0, 0, 2.5], { emissive: 0.5, detail: 3, rot: [1.57, 0.52] }],
];

interface Car {
  readonly root: TransformNode;
  readonly lid: TransformNode;
  readonly pips: readonly TransformNode[];
}

class PapierfliegerPost extends KitMinigame<PostLogic, PostEvent> {
  private cars: Car[] = [];
  private readonly planes = new Map<Slot, NodePool<TransformNode>>();
  private readonly arrows = new Map<Slot, TransformNode>();
  private wind: WindView | null = null;

  constructor() {
    super(INFO, 'post', PostLogic, PostBot);
  }

  protected async build(stage: MinigameStage, logic: PostLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'draufsicht', LAWN, { zoom: 0.8 });
    await buildArena(stage, LAWN, { ort: 'garten', kulisse: true });
    buildProp(stage, 'gleis', TRACK, 0);
    this.wind = new WindView(stage, {
      halfX: 8,
      socks: [-7.6, 7.6].map((x) => ({ x, z: 1 })),
      streaks: [-2.4, -0.6, 1.2, 2.6].map((z) => ({ y: 1.3, z })),
    });
    for (const { id } of logic.boxes) {
      await stage.pace();
      const color = WAGONS[id % WAGONS.length] ?? WAGONS[0];
      const root = buildProp(stage, 'postwagen', wagon(color), id, { z: TRACK_Z });
      this.cars.push({
        root,
        lid: buildProp(stage, 'klappe-zu', LID, id, { parent: root, y: 1.68, z: 0.1 }),
        pips: Array.from({ length: MOST }, (_, n) =>
          buildProp(stage, 'portopunkt', PIP, id * 10 + n, { parent: root, y: 1.62 }),
        ),
      });
    }
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      const pool = new NodePool(() =>
        buildProp(stage, 'papierflieger', PLANE, stage.count, { slotColor }),
      );
      await pool.warm(stage, 4);
      this.planes.set(slot, pool);
      this.arrows.set(slot, buildProp(stage, 'flugpfeil', ARROW, slot, { slotColor }));
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: PostLogic) {
    if (input.type === 'move') return logic.setStick(slot, input.x);
    return input.type === 'press' && input.button === 'a' ? logic.throwPlane(slot) : null;
  }

  protected override banner({ nextWind }: PostLogic) {
    return nextWind === null ? undefined : 'Der Wind dreht gleich!';
  }

  protected onEvent(event: PostEvent, fx: Sdk.MinigameFx): void {
    switch (event.type) {
      case 'throw': {
        fx.sound('whoosh', { volume: 0.3, pitch: 1.6 });
        return;
      }
      case 'warn':
      case 'wind': {
        fx.sound('whoosh', { volume: event.type === 'wind' ? 0.6 : 0.3, pitch: 0.6 });
        return;
      }
      case 'hit':
      case 'centre': {
        const { points, slot, x } = event;
        const color = this.figures.get(slot)?.player.color;
        fx.sound('coin', { pitch: 0.8 + points * 0.1 });
        const kind = event.type === 'centre' ? 'confetti' : 'sparkle';
        fx.burst(kind, { x, y: 1.8, z: TRACK_Z }, color);
        return;
      }
      case 'closed':
      case 'miss': {
        fx.sound('bump', { volume: event.type === 'closed' ? 0.45 : 0.2, pitch: 1.3 });
        fx.burst('dust', { x: event.x, y: 1, z: TRACK_Z });
      }
    }
  }

  protected sync(dt: number, logic: PostLogic): void {
    const now = logic.clock.time;
    this.wind?.sync(this.over ? 0 : logic.wind / R.wind, now, dt);
    for (const box of logic.boxes) this.syncBox(box, logic.isClosed(box));
    for (const [index, { aim, slot, x }] of logic.senders.entries()) {
      const pool = this.planes.get(slot);
      const flying = logic.planes.filter((plane) => plane.slot === slot);
      for (const { id, vx, vz, x: px, z } of flying) {
        const node = pool?.acquire(id);
        node?.position.set(px, 1.3 + Math.sin(now * 5 + id) * 0.08, z + BASE);
        node?.rotation.set(0, Math.atan2(vx, vz), (-logic.wind / R.wind) * 0.4);
      }
      pool?.retain(new Set(flying.map(({ id }) => id)));
      const arrow = this.arrows.get(slot);
      arrow?.setEnabled(!this.over);
      arrow?.position.set(x, 0.12 + index * 0.01, BASE);
      if (arrow) arrow.rotation.y = aim;
      const figure = this.figures.get(slot);
      figure?.place(x, BASE - 0.3, this.over ? Math.PI : aim);
      const throwing = flying.some(({ z }) => z < 1.4);
      figure?.show({ stunned: false, moving: false, dashing: throwing }, dt, this.over);
    }
  }

  private syncBox({ id, value, x }: Letterbox, closed: boolean): void {
    const car = this.cars[id];
    if (!car) return;
    car.root.position.x = x;
    car.lid.setEnabled(closed);
    for (const [n, pip] of car.pips.entries()) {
      pip.setEnabled(n < value && !closed);
      // Wie auf einem Würfel: höchstens drei nebeneinander.
      const row = n < 3 ? 0 : 1;
      const inRow = row === 0 ? Math.min(3, value) : value - 3;
      pip.position.x = ((n % 3) - (inRow - 1) / 2) * 0.38;
      pip.position.z = 0.1 + (value > 3 ? (row === 0 ? 0.2 : -0.2) : 0);
    }
  }
}

export const papierfliegerPost: Sdk.MinigameModule = {
  info: INFO,
  create: () => new PapierfliegerPost(),
};
