/**
 * Größter Kürbis (MG-145) – Ansicht: ein Acker aus Augenhöhe, die Kamera rückt den Figuren nach. Nahe
 * Kürbisse wirken riesig, ferne klein. Beim Auflösen rollen alle nebeneinander in eine Reihe, der
 * größte trägt die Krone, und jede Figur steht vor ihrem.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  KitMinigame,
  type KitCamera,
  type MinigameStage,
  type PropPart,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { KuerbisBot } from './bot.ts';
import { GROESSTER_KUERBIS_INFO as INFO } from './info.ts';
import {
  FIELD,
  KUERBIS_RULES as R,
  KuerbisLogic,
  type Farmer,
  type KuerbisEvent,
} from './logic.ts';

const ACRE = arenaLayout({
  form: 'eckig',
  halfX: FIELD.kind === 'rect' ? FIELD.halfX : 8,
  halfZ: FIELD.kind === 'rect' ? FIELD.halfZ : 8,
});
const LACK = { finish: 'lack', detail: 14 } as const;
const MATT = { finish: 'matt', detail: 12 } as const;
/** So lange rollen die Kürbisse in die Reihe (s). */
const ROLL_S = 0.7;
const ROW_Z = -1.2;

/** Kürbis mit Durchmesser 1, Unterkante bei 0. */
const PUMPKIN: readonly PropPart[] = [
  ['ball', [0.62, 0.8, 0.98], '#ff922b', [0, 0.4, 0], LACK],
  ['ball', [0.98, 0.8, 0.62], '#ff922b', [0, 0.4, 0], LACK],
  ['ball', [0.86, 0.76, 0.86], '#f76707', [0, 0.39, 0], LACK],
  ['cyl', [0.1, 0.16, 0.22], '#2b8a3e', [0.02, 0.86, 0], { ...MATT, rot: [0, 0, -0.25] }],
];
const CROWN: readonly PropPart[] = [
  ['cyl', [0.86, 0.72, 0.36], '#ffd43b', [0, 0, 0], { ...LACK, emissive: 0.35 }],
  ...[0, 1, 2, 3, 4].map((n): PropPart => {
    const angle = (n / 5) * Math.PI * 2;
    const at = [Math.cos(angle) * 0.38, 0.28, Math.sin(angle) * 0.38];
    return ['ball', [0.2, 0.34, 0.2], '#ffd43b', at, { ...LACK, emissive: 0.35 }];
  }),
];
const FURROWS: readonly PropPart[] = [-5.4, -2.1, 0.5, 3.1, 5.5].map((z): PropPart => {
  return ['box', [15.4, 0.08, 0.5], '#8a5a3c', [0, 0.03, z], MATT];
});

class GroessterKuerbis extends KitMinigame<KuerbisLogic, KuerbisEvent> {
  private camera: KitCamera | null = null;
  private readonly nodes: TransformNode[] = [];
  private crown: TransformNode | null = null;

  constructor() {
    super(INFO, 'kuerbis', KuerbisLogic, KuerbisBot);
  }

  protected async build(stage: MinigameStage, _logic: KuerbisLogic, ctx: Sdk.MinigameContext) {
    this.camera = createCamera(stage, 'verfolger', ACRE, { zoom: 0.98, targetY: 1.6 });
    // Fast auf Augenhöhe: So trickst die Perspektive.
    this.camera.camera.beta = 1.3;
    await buildArena(stage, ACRE, { ort: 'garten', kulisse: true });
    buildProp(stage, 'furche', FURROWS, 0);
    for (let n = 0; n < R.count; n++) {
      await stage.pace();
      this.nodes.push(buildProp(stage, 'kuerbis', PUMPKIN, n, { hidden: true }));
    }
    this.crown = buildProp(stage, 'krone', CROWN, 0, { hidden: true });
    for (const player of ctx.players) {
      await stage.pace();
      this.figures.set(player.slot, await SlotFigure.create(stage, player, { ringRadius: 0.55 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: KuerbisLogic): null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    return null;
  }

  protected override status(slot: Slot, logic: KuerbisLogic) {
    const farmer = logic.farmer(slot);
    if (!farmer || logic.rounds.phase !== 'loesen') return undefined;
    return farmer.pick === null ? 'nichts gewählt' : `+${String(farmer.gain)}`;
  }

  protected override banner({ factor, rounds }: KuerbisLogic) {
    if (rounds.phase === 'loesen') return 'Der hier war der Größte!';
    if (rounds.phase === 'warten') return undefined;
    return factor > 1 ? `Der Größte zählt ${String(factor)}-fach!` : 'Welcher ist der Größte?';
  }

  protected onEvent(event: KuerbisEvent, fx: Sdk.MinigameFx): void {
    if (event.type === 'phase') {
      if (event.phase === 'zeigen') fx.sound('pop');
      if (event.phase === 'loesen') fx.sound('whoosh', { pitch: 0.8 });
      return;
    }
    const { gain, slot } = event.farmer;
    const figure = this.figures.get(slot);
    if (gain <= 0 || !figure) return;
    fx.sound('coin', { volume: 0.4 });
  }

  protected sync(dt: number, logic: KuerbisLogic): void {
    const { rounds } = logic;
    const now = logic.clock.time;
    const solving = rounds.phase === 'loesen' || rounds.phase === 'ende';
    const roll = solving ? Math.min(1, rounds.since(now) / ROLL_S) : 0;
    const grow = rounds.phase === 'zeigen' ? rounds.share(now) : 1;
    for (const [n, node] of this.nodes.entries()) {
      const pumpkin = logic.pumpkins[n];
      node.setEnabled(pumpkin !== undefined);
      if (!pumpkin) continue;
      const { rank, size, x, z } = pumpkin;
      const goal = rowX(rank);
      node.position.set(x + (goal - x) * roll, 0.02, z + (ROW_Z - z) * roll);
      node.scaling.setAll(size * Math.max(0.01, grow));
      node.rotation.y = pumpkin.id * 1.3 + roll * 3;
      if (rank === 0)
        this.crown?.position.set(goal, size * 0.88 + 0.2 + Math.sin(now * 5) * 0.06, ROW_Z);
    }
    this.crown?.setEnabled(solving && roll === 1);
    for (const farmer of logic.farmers) this.place(farmer, logic, roll, dt);
    const eyes = solving ? [{ x: 0, z: ROW_Z - 1 }] : logic.farmers;
    this.camera?.follow(eyes, dt);
  }

  private place(farmer: Farmer, logic: KuerbisLogic, roll: number, dt: number): void {
    const figure = this.figures.get(farmer.slot);
    const own = logic.pumpkins.find(({ id }) => id === farmer.pick);
    let { heading, x, z } = farmer;
    if (roll > 0) {
      // Wer beim selben Kürbis steht, stellt sich nebeneinander davor.
      const crowd = logic.farmers.filter(({ pick }) => pick === farmer.pick);
      const side = (crowd.indexOf(farmer) - (crowd.length - 1) / 2) * 0.85;
      const goalX = own ? rowX(own.rank) + side : side + 7.4;
      x += (goalX - x) * roll;
      z += (ROW_Z - 2.3 - z) * roll;
      heading = Math.PI;
    }
    figure?.place(x, z, heading);
    const moving = roll > 0 ? roll < 1 : Math.hypot(farmer.stickX, farmer.stickY) > 0.15;
    const stunned = roll === 1 && farmer.gain === 0 && logic.rounds.phase === 'loesen';
    const cheers = roll === 1 && own?.rank === 0;
    figure?.show({ stunned, dashing: cheers, moving }, dt, this.over);
  }
}

/** Platz in der Reihe: der Größte in der Mitte, daneben immer kleinere. */
function rowX(rank: number): number {
  const side = rank % 2 === 0 ? 1 : -1;
  return side * Math.ceil(rank / 2) * 2.5;
}

export const groessterKuerbis: Sdk.MinigameModule = {
  info: INFO,
  create: () => new GroessterKuerbis(),
};
