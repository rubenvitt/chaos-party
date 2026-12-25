/**
 * Drachensteigen (MG-138) – Ansicht: Himmel von der Seite, unten die vier Figuren mit ihren Leinen.
 * Der Windsack kündigt die Böe an, helle Ringe zeigen den Aufwind, und der höchste Drachen trägt
 * die Krone. Logik in `logic.ts`.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import {
  KitMinigame,
  SLOT_COLOR,
  SlotFigure,
  buildArena,
  buildProp,
  createCamera,
  type MinigameStage,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { KiteBot } from './bot.ts';
import { DRACHENSTEIGEN_INFO as INFO } from './info.ts';
import { KITE_RULES as R, KiteLogic, MEADOW, type Kite, type KiteEvent } from './logic.ts';

const MATT = { finish: 'matt', detail: 12 } as const;
const LACK = { finish: 'lack', detail: 14 } as const;
const HAND = { y: 1.15, z: 0.2 };
const QUARTER = Math.PI / 4;

const KITE: readonly PropPart[] = [
  [
    'box',
    [0.92, 0.92, 0.07],
    SLOT_COLOR,
    [0, 0, 0],
    { ...LACK, emissive: 0.15, rot: [0, 0, QUARTER] },
  ],
  ['box', [0.4, 0.4, 0.09], '#ffffff', [0, 0.12, 0], { ...LACK, rot: [0, 0, QUARTER] }],
  ['box', [0.06, 1.26, 0.11], '#8a5a3c', [0, 0, 0], MATT],
  ['box', [1.26, 0.06, 0.11], '#8a5a3c', [0, 0, 0], MATT],
  ...[0, 1, 2].flatMap((n): PropPart[] => {
    const y = -0.85 - n * 0.32;
    const x = n % 2 ? 0.08 : -0.08;
    return [
      ['box', [0.34, 0.12, 0.05], n % 2 ? '#ffffff' : SLOT_COLOR, [x, y, 0], LACK],
      ['box', [0.04, 0.32, 0.03], '#8a5a3c', [x / 2, y + 0.15, 0.02], MATT],
    ];
  }),
];
/** Leine der Länge 1 nach oben, das Spiel streckt und neigt sie. */
const STRING: readonly PropPart[] = [
  ['cyl', [0.035, 0.035, 1], '#5b4636', [0, 0.5, 0], { ...MATT, detail: 5 }],
];
const CROWN: readonly PropPart[] = [
  ['cyl', [0.46, 0.4, 0.18], '#ffc21f', [0, 0, 0], { ...LACK, emissive: 0.4 }],
  ...[-0.16, 0, 0.16].map((x): PropPart => {
    return ['ball', [0.13, 0.24, 0.13], '#ffc21f', [x, 0.16, 0], { ...LACK, emissive: 0.4 }];
  }),
];
const RINGS = 5;
const THERMAL: readonly PropPart[] = [
  [
    'ring',
    [R.thermal.halfX * 2, 0.1],
    '#fff6a8',
    [0, 0, 0],
    { detail: 22, emissive: 0.6, alpha: 0.75 },
  ],
];
const SOCK: readonly PropPart[] = [0, 1, 2, 3].map((n): PropPart => {
  const width = 0.62 - n * 0.1;
  const at = [0.28 + n * 0.42, 0, 0];
  const color = n % 2 ? '#ffffff' : '#ff6b1a';
  return ['cyl', [width, width - 0.1, 0.42], color, at, { ...LACK, rot: [0, 0, Math.PI / 2] }];
});
const MAST: readonly PropPart[] = [['cyl', [0.12, 0.18, 4], '#ffffff', [0, 2, 0], LACK]];
const CLOUD: readonly PropPart[] = [
  ['ball', [1.5, 0.7, 0.5], '#ffffff', [0, 0, 0], MATT],
  ['ball', [0.9, 0.8, 0.5], '#ffffff', [-0.45, 0.2, 0], MATT],
  ['ball', [1, 0.9, 0.5], '#ffffff', [0.35, 0.25, 0], MATT],
];

class Drachensteigen extends KitMinigame<KiteLogic, KiteEvent> {
  private readonly kites = new Map<Slot, { kite: TransformNode; string: TransformNode }>();
  private readonly rings: TransformNode[] = [];
  private readonly clouds: TransformNode[] = [];
  private crown: TransformNode | null = null;
  private sock: TransformNode | null = null;

  constructor() {
    super(INFO, 'drachen', KiteLogic, KiteBot);
  }

  protected async build(stage: MinigameStage, _logic: KiteLogic, ctx: Sdk.MinigameContext) {
    const { camera } = createCamera(stage, 'seite', MEADOW, { zoom: 1.06, targetY: 4.9 });
    camera.beta = 1.46;
    await buildArena(stage, MEADOW, { ort: 'garten', kulisse: true });
    const pole = { x: R.halfX + 1.1, z: 1.2 };
    buildProp(stage, 'mast', MAST, 0, pole);
    this.sock = buildProp(stage, 'windsack', SOCK, 0, { ...pole, y: 3.9 });
    this.crown = buildProp(stage, 'krone', CROWN, 0, { hidden: true });
    for (let n = 0; n < RINGS; n++) {
      this.rings.push(buildProp(stage, 'aufwind', THERMAL, n, { z: 0.6, hidden: true }));
    }
    for (let n = 0; n < 3; n++) {
      const at = { x: (n - 1) * 6.5, y: 7.4 + (n % 2) * 1.4, z: 3.4 };
      this.clouds.push(buildProp(stage, 'wolke', CLOUD, n, at));
    }
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      await stage.pace();
      this.kites.set(slot, {
        kite: buildProp(stage, 'drachen', KITE, slot, { slotColor }),
        string: buildProp(stage, 'leine', STRING, slot),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: KiteLogic): null {
    if (input.type === 'move') logic.steer(slot, input.x);
    return null;
  }

  protected override status(slot: Slot, logic: KiteLogic) {
    const kite = logic.kite(slot);
    if (!kite) return undefined;
    const now = logic.clock.time;
    if (now < kite.tangledUntil) return 'verheddert!';
    if (now < kite.fallUntil) return 'trudelt ab';
    if (logic.inThermal(kite)) return 'im Aufwind';
    return logic.top === slot ? 'ganz oben' : undefined;
  }

  protected override banner(logic: KiteLogic) {
    const { gust } = logic;
    if (!gust) return undefined;
    return gust.way > 0 ? 'Böe nach rechts!' : 'Böe nach links!';
  }

  protected onEvent(event: KiteEvent, fx: Sdk.MinigameFx, logic: KiteLogic): void {
    switch (event.type) {
      case 'warn':
        fx.sound('buzz', { volume: 0.35, pitch: 0.7 });
        return;
      case 'gust':
        fx.sound('whoosh', { pitch: 0.8 });
        return;
      case 'thermal':
        fx.sound('pop', { volume: 0.3, pitch: 1.5 });
        return;
      case 'crash': {
        const kite = logic.kite(event.slot);
        fx.sound('fall', { volume: 0.7 });
        fx.burst('dust', { x: kite?.x ?? 0, y: kite?.y ?? 0, z: 0 });
        return;
      }
      case 'tangle':
        fx.sound('hit', { volume: 0.7 });
        fx.burst('impact', { x: event.x, y: event.y, z: 0 });
        return;
      case 'lead':
        fx.sound('tick', { volume: 0.3, pitch: 1.4 });
    }
  }

  protected sync(dt: number, logic: KiteLogic): void {
    const now = logic.clock.time;
    const { gust, thermal } = logic;
    const blows = gust !== null && now >= gust.at;
    if (this.sock) {
      // Vor der Böe hebt er sich in ihre Richtung, sonst hängt er herunter.
      const way = gust?.way ?? (this.sock.rotation.y === 0 ? 1 : -1);
      this.sock.rotation.y = way > 0 ? 0 : Math.PI;
      const hang = gust ? 0.1 : 1.1;
      this.sock.rotation.z += (-hang - this.sock.rotation.z) * Math.min(1, dt * 6);
    }
    for (const [n, cloud] of this.clouds.entries()) {
      const x = cloud.position.x + dt * (blows ? gust.way * 7 : 0.25 + n * 0.1);
      cloud.position.x = x > 11 ? -11 : x < -11 ? 11 : x;
    }
    for (const [n, ring] of this.rings.entries()) {
      const share = (n / RINGS + now * 0.16) % 1;
      ring.setEnabled(thermal !== null && (now >= thermal.from || n === 0));
      const y = thermal && now < thermal.from ? 1 : 1 + share * 8.4;
      ring.position.set(thermal?.x ?? 0, y, 0.6);
    }
    this.crown?.setEnabled(logic.top !== null);
    for (const kite of logic.kites) this.syncKite(kite, logic, now, dt);
  }

  private syncKite(kite: Kite, logic: KiteLogic, now: number, dt: number): void {
    const { home, slot, tilt, x, y } = kite;
    const rig = this.kites.get(slot);
    if (!rig) return;
    const falls = logic.falling(kite) && !this.over;
    rig.kite.position.set(x, y, 0);
    rig.kite.scaling.setAll(1.2);
    rig.kite.rotation.z = -tilt + (falls ? Math.sin(now * 14) * 0.8 : 0);
    const [dx, dy] = [x - home, y - HAND.y];
    rig.string.position.set(home, HAND.y, 0.06);
    rig.string.rotation.z = -Math.atan2(dx, dy);
    rig.string.scaling.y = Math.hypot(dx, dy);
    if (slot === logic.top) this.crown?.position.set(x, y + 0.92, -0.1);
    const figure = this.figures.get(slot);
    // Die Figur schaut ihrem Drachen nach und stemmt sich gegen den Zug.
    figure?.place(home, HAND.z, Math.PI - Math.max(-0.8, Math.min(0.8, dx * 0.2)));
    if (figure) figure.root.rotation.z = this.over ? 0 : kite.stick * -0.18;
    figure?.show({ stunned: falls, moving: false }, dt, this.over);
  }
}

export const drachensteigen: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Drachensteigen(),
};
