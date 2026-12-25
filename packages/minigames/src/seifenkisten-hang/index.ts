/**
 * Seifenkisten-Hang (MG-133) – Ansicht: Blick von der Seite auf einen schrägen Hang, das Feld rollt
 * nach links hinunter. Fugen im Boden zeigen das Tempo, Strohballen rollen sichtbar weiter.
 * Logik in `logic.ts`.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  GroupView,
  KitMinigame,
  SLOT_COLOR,
  SlotFigure,
  buildArena,
  buildProp,
  createCamera,
  goalArch,
  propPool,
  type MinigameStage,
  type NodePool,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { SoapboxBot } from './bot.ts';
import { SEIFENKISTEN_HANG_INFO as INFO } from './info.ts';
import { SOAPBOX_RULES as R, SoapboxLogic, type Kart, type SoapboxEvent } from './logic.ts';

const [NEAR, FAR] = [-12, 12];
const HILL = arenaLayout({ form: 'eckig', halfX: 9, halfZ: R.halfZ - 0.9 });
/** Gefälle im Bild: So tief liegt eine Stelle x. */
const FALL = 0.17;
const TILT = Math.atan(FALL);
const slopeY = (x: number) => 2.4 + x * FALL;
const SEAM_M = 5;
const MATT = { finish: 'matt', detail: 12 } as const;
const LACK = { finish: 'lack', detail: 16 } as const;

/** Keil unter der Fahrbahn: So sieht man den Hang auch an der Vorderkante. */
const SLOPE: readonly PropPart[] = [
  ['box', [24.8, 0.3, R.halfZ * 2 + 0.5], '#a9c46c', [0, 2.25, 0], { ...MATT, rot: [0, 0, TILT] }],
  ['box', [24.8, 5, R.halfZ * 2 + 0.3], '#7a5230', [0, -0.4, 0], { ...MATT, rot: [0, 0, TILT] }],
];
const SEAM: readonly PropPart[] = [
  ['box', [0.14, 0.03, R.halfZ * 2 + 0.5], '#8fae52', [0, 0.02, 0], MATT],
  ['box', [0.14, 0.4, 0.14], '#ffffff', [0, 0.2, R.halfZ + 0.2], LACK],
];
const KART: readonly PropPart[] = [
  ['box', [1.5, 0.26, 0.7], SLOT_COLOR, [0, 0.36, 0], LACK],
  ['box', [0.5, 0.2, 0.5], SLOT_COLOR, [0.86, 0.34, 0], LACK],
  ['box', [0.12, 0.62, 0.66], '#c98b4f', [-0.62, 0.72, 0], MATT],
  ['box', [0.3, 0.27, 0.71], '#ffffff', [0.4, 0.36, 0], LACK],
  ...[-0.5, 0.62].flatMap((x): PropPart[] =>
    [-0.42, 0.42].map((z): PropPart => {
      return ['cyl', [0.44, 0.44, 0.12], '#2b2b33', [x, 0.22, z], { ...MATT, rot: [Math.PI / 2] }];
    }),
  ),
];
const BALE: readonly PropPart[] = [
  ['cyl', [1.16, 1.16, 1.05], '#f0c75e', [0, 0, 0], { ...MATT, rot: [Math.PI / 2] }],
  ['cyl', [0.7, 0.7, 1.08], '#d9a441', [0, 0, 0], { ...MATT, rot: [Math.PI / 2] }],
  ['box', [1.18, 0.1, 0.5], '#c98b1f', [0, 0, 0], MATT],
];
const RAMP: readonly PropPart[] = [
  [
    'box',
    [1.9, 0.12, R.ramp.halfZ * 2],
    '#4dabf7',
    [-0.85, 0.32, 0],
    { ...LACK, rot: [0, 0, 0.36] },
  ],
  ['box', [0.1, 0.66, R.ramp.halfZ * 2], '#ffffff', [0, 0.33, 0], LACK],
  ...[-0.4, 0.05, 0.5].map((z): PropPart => {
    return ['box', [0.5, 0.05, 0.14], '#ffffff', [-0.8, 0.41, z], { ...LACK, rot: [0, 0, 0.36] }];
  }),
];
const SPOT: readonly PropPart[] = [['disc', [1.3], '#3a2415', [0, 0.04, 0], { alpha: 0.35 }]];

class SeifenkistenHang extends KitMinigame<SoapboxLogic, SoapboxEvent> {
  private readonly view = new GroupView({ ahead: 3.4, lead: 3 });
  private readonly karts = new Map<Slot, TransformNode>();
  private readonly spots = new Map<Slot, TransformNode>();
  private seams: NodePool<TransformNode> | null = null;
  private bales: NodePool<TransformNode> | null = null;
  private ramps: NodePool<TransformNode> | null = null;
  private goal: TransformNode | null = null;

  constructor() {
    super(INFO, 'seifenkiste', SoapboxLogic, SoapboxBot);
  }

  protected async build(stage: MinigameStage, _logic: SoapboxLogic, ctx: Sdk.MinigameContext) {
    const { camera } = createCamera(stage, 'seite', HILL, { zoom: 0.94, targetY: 1.9 });
    // Etwas steiler als die Vorlage: Die Spuren quer zum Hang müssen zu unterscheiden sein.
    camera.beta = 0.98;
    await buildArena(stage, HILL, { ort: 'wald', kulisse: true });
    buildProp(stage, 'hang', SLOPE, 0);
    this.seams = await propPool(stage, 'hangfuge', SEAM, 6);
    this.bales = await propPool(stage, 'strohballen', BALE, 12);
    this.ramps = await propPool(stage, 'sprungschanze', RAMP, 2);
    this.goal = buildProp(stage, 'zielbogen', goalArch(R.halfZ * 2 + 1, 3.6), 0, { hidden: true });
    this.goal.rotation.y = Math.PI / 2;
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      await stage.pace();
      this.karts.set(slot, buildProp(stage, 'seifenkiste', KART, slot, { slotColor }));
      this.spots.set(slot, buildProp(stage, 'schatten', SPOT, slot, { hidden: true }));
      const figure = await SlotFigure.create(stage, player, { badgeHeight: 1.95 });
      figure.root.scaling.scaleInPlace(0.8);
      this.figures.set(slot, figure);
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: SoapboxLogic): null {
    if (input.type === 'move') logic.steer(slot, input.x, input.y);
    return null;
  }

  protected override status(slot: Slot, logic: SoapboxLogic) {
    const kart = logic.kart(slot);
    if (!kart) return undefined;
    if (kart.resting) return 'Stick anstupsen';
    if (logic.flying(kart)) return 'fliegt!';
    return logic.clock.time - kart.bumpedAt < 0.6 ? 'im Stroh' : undefined;
  }

  protected onEvent(event: SoapboxEvent, fx: Sdk.MinigameFx, logic: SoapboxLogic): void {
    const kart = logic.kart(event.slot);
    const x = this.place(kart?.distance ?? 0);
    const at = { x, y: slopeY(x) + 0.5, z: kart?.z ?? 0 };
    switch (event.type) {
      case 'bale':
        fx.sound('bump', { volume: 0.7, pitch: 0.8 });
        fx.burst('dust', at, '#f0c75e');
        fx.shake(0.08);
        return;
      case 'jump':
        fx.sound('whoosh', { pitch: 1.2 });
        return;
      case 'land':
        fx.sound('bump', { volume: 0.4, pitch: 1.2 });
        fx.burst('dust', at);
        return;
      case 'nudge':
        fx.sound('hit', { volume: 0.4 });
        return;
      case 'finish':
        fx.sound('cheer');
        fx.burst('confetti', { ...at, y: at.y + 1.6 });
    }
  }

  protected sync(dt: number, logic: SoapboxLogic, stage: MinigameStage): void {
    const { view } = this;
    view.update(logic.karts, dt, stage.ctx.testMode || dt === 0);
    /** Stellt etwas an seine Stelle auf dem Hang, sofern sie im Bild ist. */
    const lay = (pool: NodePool<TransformNode> | null, key: number, at: number, z = 0, up = 0) => {
      const x = this.place(at);
      if (x < NEAR || x > FAR) return null;
      const node = pool?.acquire(key) ?? null;
      node?.position.set(x, slopeY(x) + up, z);
      if (node) node.rotation.z = TILT;
      return node;
    };
    this.seams?.recycle();
    this.bales?.recycle();
    this.ramps?.recycle();
    const first = Math.ceil((view.anchor + NEAR) / SEAM_M);
    for (let n = first; view.place(n * SEAM_M) < FAR; n++) lay(this.seams, n, n * SEAM_M);
    for (const [n, ramp] of logic.ramps.entries()) {
      lay(this.ramps, n, ramp.x, ramp.z)?.rotation.set(0, Math.PI, -TILT);
    }
    for (const { id, x, z } of logic.bales) {
      const node = lay(this.bales, id, x, z, 0.58);
      if (node) node.rotation.z = x / 0.58;
    }
    this.seams?.sweep();
    this.bales?.sweep();
    this.ramps?.sweep();
    if (this.goal) {
      const x = this.place(R.course);
      this.goal.setEnabled(x > NEAR);
      this.goal.position.set(x, slopeY(x), 0);
    }
    for (const kart of logic.karts) this.syncKart(kart, logic, dt);
  }

  /** Die Strecke läuft im Bild nach links, dort ist neben der Punkteliste Platz. */
  private place(distance: number): number {
    return -this.view.place(distance);
  }

  private syncKart(kart: Kart, logic: SoapboxLogic, dt: number): void {
    const { slot, vz, z } = kart;
    const x = Math.min(FAR - 0.6, this.place(kart.distance));
    const up = logic.height(kart);
    const y = slopeY(x) + up;
    const node = this.karts.get(slot);
    const bump = logic.clock.time - kart.bumpedAt < 0.4 && !this.over;
    const shake = bump ? Math.sin(logic.clock.time * 45) * 0.12 : 0;
    node?.position.set(x, y, z);
    // Vorn zeigt nach −x, Lenken dreht die Nase quer.
    node?.rotation.set(0, Math.PI + vz * 0.07 + shake, up > 0 ? 0 : -TILT);
    const spot = this.spots.get(slot);
    spot?.setEnabled(up > 0.1);
    spot?.position.set(x, slopeY(x), z);
    if (spot) spot.rotation.z = TILT;
    const figure = this.figures.get(slot);
    figure?.place(x + 0.18, z, -Math.PI / 2, y + 0.4);
    figure?.show({ stunned: bump, moving: false, dashing: up > 0 }, dt, this.over);
  }
}

export const seifenkistenHang: Sdk.MinigameModule = {
  info: INFO,
  create: () => new SeifenkistenHang(),
};
