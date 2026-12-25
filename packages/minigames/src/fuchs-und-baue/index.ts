/**
 * Fuchs und Baue (MG-115) – Ansicht: ein Hügel mit vier Bauen, links, hinten, rechts und vorn wie am
 * Stick. Die Möhren davor zeigen, was der Bau wert ist, Pfotenabdrücke die frische Spur. Erst beim
 * Graben sieht man, wer wo saß; Fähnchen zeigen, wer wohin gezeigt hat.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  mergedPool,
  SLOT_COLOR,
  VoteMinigame,
  type MinigameStage,
  type NodePool,
  type PropPart,
  type Spot,
} from '@chaos-party/minigame-kit/babylon';
import type { Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { FuchsBot } from './bot.ts';
import { FUCHS_UND_BAUE_INFO as INFO } from './info.ts';
import { DENS, FuchsLogic, type Den, type FuchsEvent, type FuchsPhase } from './logic.ts';

const HILL = arenaLayout({ form: 'insel', radius: 6.6 });
const Y = HILL.surfaceY;
const MATT = { finish: 'matt', detail: 16 } as const;
const LACK = { finish: 'lack', detail: 12 } as const;
const AT: Readonly<Record<Den, { x: number; z: number }>> = {
  links: { x: -4.4, z: 0.6 },
  oben: { x: 0, z: 3.3 },
  rechts: { x: 4.4, z: 0.6 },
  unten: { x: 0, z: -1.7 },
};
const DEN: readonly PropPart[] = [
  ['ball', [2.8, 2.1, 2], '#8a5a3c', [0, 0.1, 0.3], MATT],
  ['ball', [2.6, 0.9, 1.7], '#7bc043', [0, 0.85, 0.45], MATT],
  ['ball', [1.3, 1.15, 0.5], '#2b1a10', [0, 0.42, -0.62], MATT],
];
const CARROT: readonly PropPart[] = [
  ['cyl', [0.24, 0.04, 0.55], '#ff7a00', [0, 0.28, 0], LACK],
  ['ball', [0.24, 0.12, 0.24], '#ff7a00', [0, 0.56, 0], LACK],
];
const LEAVES: readonly PropPart[] = [['cyl', [0.26, 0.05, 0.26], '#2f9e44', [0, 0.7, 0], LACK]];
const TRACK: readonly PropPart[] = [0.95, 1.6, 2.25].flatMap((z, n): PropPart[] => [
  ['ball', [0.36, 0.08, 0.32], '#5b3d22', [n % 2 === 0 ? 0.2 : -0.2, 0.05, z - 3], MATT],
  [
    'ball',
    [0.13, 0.08, 0.13],
    '#5b3d22',
    [(n % 2 === 0 ? 0.2 : -0.2) - 0.16, 0.05, z - 2.74],
    MATT,
  ],
  [
    'ball',
    [0.13, 0.08, 0.13],
    '#5b3d22',
    [(n % 2 === 0 ? 0.2 : -0.2) + 0.16, 0.05, z - 2.74],
    MATT,
  ],
]);
const FOX: readonly PropPart[] = [
  ['ball', [0.95, 1.15, 0.85], '#e8671b', [0, 0.6, 0], LACK],
  ['ball', [0.95, 0.85, 0.85], '#f07b2c', [0, 1.42, 0], LACK],
  ['cyl', [0, 0.34, 0.42], '#e8671b', [-0.28, 1.95, 0], { ...LACK, detail: 4 }],
  ['cyl', [0, 0.34, 0.42], '#e8671b', [0.28, 1.95, 0], { ...LACK, detail: 4 }],
  ['ball', [0.42, 0.32, 0.6], '#ffffff', [0, 1.28, -0.4], LACK],
  ['ball', [0.14], '#1d1410', [0, 1.34, -0.7], LACK],
  ['ball', [0.12], '#1d1410', [-0.2, 1.55, -0.38], LACK],
  ['ball', [0.12], '#1d1410', [0.2, 1.55, -0.38], LACK],
  ['ball', [0.5, 0.5, 1.2], '#f07b2c', [0.5, 0.6, 0.7], LACK],
  ['ball', [0.3, 0.3, 0.4], '#ffffff', [0.55, 0.65, 1.25], LACK],
];
const FLAG: readonly PropPart[] = [
  ['cyl', [0.07, 0.07, 1.2], '#c98b4f', [0, 0.6, 0], MATT],
  ['box', [0.5, 0.34, 0.05], SLOT_COLOR, [0.26, 1.05, 0], LACK],
];

class FuchsUndBaue extends VoteMinigame<FuchsPhase, FuchsEvent, FuchsLogic> {
  private carrots: NodePool<TransformNode> | null = null;
  private leaves: NodePool<TransformNode> | null = null;
  private track: TransformNode | null = null;
  private fox: TransformNode | null = null;
  private readonly flags = new Map<Slot, TransformNode>();

  constructor() {
    super(INFO, 'fuchs', FuchsLogic, FuchsBot);
  }

  protected async build(stage: MinigameStage, _logic: FuchsLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', HILL, { zoom: 0.8, targetY: 0.4 });
    await buildArena(stage, HILL, { ort: 'wald', kulisse: true });
    for (const den of DENS) {
      await stage.pace();
      buildProp(stage, 'bau', DEN, den, { ...AT[den], y: Y });
    }
    this.carrots = await mergedPool(stage, 'moehre', CARROT, 15);
    this.leaves = await mergedPool(stage, 'moehrengruen', LEAVES, 15);
    this.track = buildProp(stage, 'spur', TRACK, 0, { y: Y });
    this.fox = buildProp(stage, 'fuchs', FOX, 0, { y: Y, scale: 1.25, hidden: true });
    await this.seat(stage, ctx, (index, count) => {
      return { x: (index - (count - 1) / 2) * 1.9, y: Y, z: -4.1 };
    });
    for (const { slot, color: slotColor } of ctx.players) {
      this.flags.set(slot, buildProp(stage, 'faehnchen', FLAG, slot, { slotColor, hidden: true }));
    }
    this.buildTimer(stage, 5, { y: 0.4, z: -5.7 });
  }

  protected override banner(logic: FuchsLogic) {
    if (logic.phase === 'verstecken') {
      return logic.finale ? 'Doppelte Möhren! Verstecken!' : 'Schnell, versteck dich!';
    }
    return logic.phase === 'petzen' ? 'Wo soll der Fuchs graben?' : undefined;
  }

  protected show(event: FuchsEvent | { type: 'phase' }, fx: Sdk.MinigameFx, logic: FuchsLogic) {
    if (event.type === 'fresh') {
      fx.sound('go', { volume: 0.4 });
      for (const slot of logic.slots) this.send(slot, logic);
    } else if (event.type === 'dig') {
      const { x, z } = AT[event.den];
      fx.sound(event.caught.length > 0 ? 'hit' : 'whoosh');
      fx.burst('dust', { x, y: Y + 1, z: z - 0.8 });
      if (event.caught.length > 0) fx.burst('impact', { x, y: Y + 1.4, z: z - 0.8 });
      for (const den of DENS) this.gather(den, logic);
    } else if (logic.phase === 'petzen') fx.sound('tick');
  }

  /** Alle, die in diesem Bau saßen, springen nebeneinander davor. */
  private gather(den: Den, logic: FuchsLogic): void {
    const here = logic.slots.filter((slot) => logic.shown?.hides.get(slot) === den);
    for (const [n, slot] of here.entries()) {
      const x = AT[den].x + (n - (here.length - 1) / 2) * 1.1;
      const spot: Spot = { x, y: Y, z: AT[den].z - 1.7 };
      this.send(slot, logic, spot);
    }
  }

  protected sync(dt: number, logic: FuchsLogic): void {
    this.carrots?.recycle();
    this.leaves?.recycle();
    let key = 0;
    for (const [index, den] of DENS.entries()) {
      const count = logic.carrots[index] ?? 0;
      for (let n = 0; n < count; n++) {
        const x = AT[den].x + (n - (count - 1) / 2) * 0.36;
        const spot = [x, Y + 1.25, AT[den].z + 0.1] as const;
        this.carrots?.acquire(key).position.set(...spot);
        this.leaves?.acquire(key++).position.set(...spot);
      }
    }
    const { x, z } = AT[logic.track];
    this.track?.setEnabled(logic.round >= 0);
    this.track?.position.set(x, Y, z - 0.2);
    if (this.track)
      this.track.rotation.y = logic.track === 'links' ? 0.5 : logic.track === 'rechts' ? -0.5 : 0;
    const { shown } = logic;
    this.fox?.setEnabled(shown !== null);
    if (shown) {
      const up = Math.min(1, logic.since / 0.25);
      const hole = AT[shown.dug];
      this.fox?.position.set(hole.x, Y + 0.9 * up - 0.4, hole.z + 0.3);
    }
    for (const slot of logic.slots) {
      const tip = shown?.tips.get(slot) ?? null;
      const flag = this.flags.get(slot);
      flag?.setEnabled(tip !== null);
      if (tip) flag?.position.set(AT[tip].x + 0.75 + slot * 0.22, Y + 0.7, AT[tip].z + 0.5);
      this.stand(slot, logic, dt, { stunned: shown !== null && logic.caught.includes(slot) });
    }
    this.carrots?.sweep();
    this.leaves?.sweep();
    this.syncTimer(logic);
  }
}

export const fuchsUndBaue: Sdk.MinigameModule = {
  info: INFO,
  create: () => new FuchsUndBaue(),
};
