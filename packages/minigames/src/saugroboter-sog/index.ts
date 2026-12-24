/**
 * Saugroboter-Sog (MG-018) – Ansicht: Kinderzimmer schräg von vorn. Ringe laufen auf den Roboter
 * zu (Sog) oder von ihm weg (Pusten), sein Gesicht wechselt mit der Laune. Lampen auf dem Rücken
 * zeigen, wie voll er ist.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, isMoving, polar } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  SlotFigure,
  buildArena,
  buildParts,
  buildProp,
  createCamera,
  propPool,
  type MinigameStage,
  type NodePool,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { SaugBot } from './bot.ts';
import { SAUGROBOTER_SOG_INFO as INFO } from './info.ts';
import { SAUG_RULES as R, SaugLogic, type SaugEvent, type Sweeper } from './logic.ts';

const ARENA = arenaLayout({ form: 'eckig', halfX: R.halfX + 0.3, halfZ: R.halfZ + 0.3 });
const GOLD = '#ffc21f';
const COLORS = ['#38b6e8', '#ff6b9d', '#6fcf57'] as const;
const LACK = { finish: 'lack', detail: 28 } as const;
const BODY = R.mouth * 2;

/** Teppich mit Ringen (zeigt, wie nah man am Maul ist, gibt dem Zimmer Farbe). */
const CARPET: readonly PropPart[] = [
  ['box', [R.halfX * 2, 0.04, R.halfZ * 2], '#6f7fd8', [0, 0.01, 0], { finish: 'matt' }],
  [
    'box',
    [R.halfX * 2 - 0.8, 0.04, R.halfZ * 2 - 0.8],
    '#8c9af0',
    [0, 0.02, 0],
    { finish: 'matt' },
  ],
  ...Array.from({ length: 15 }, (_, n): PropPart => {
    const at = [((n % 5) - 2) * 2.7, 0.045, (Math.floor(n / 5) - 1) * 2.8];
    return ['disc', [0.8], n % 2 ? '#a9b4ff' : '#ffd18a', at, { detail: 5 + (n % 3) * 2 }];
  }),
];
/** Roboter: flache Dose, Puffer, Deckel, Knopf. Vorn ist +Z. */
const ROBOT: readonly PropPart[] = [
  ['cyl', [BODY, BODY, 0.42], '#f4f6fa', [0, 0.3, 0], LACK],
  ['ring', [BODY, 0.18], '#e8574d', [0, 0.24, 0], LACK],
  ['cyl', [BODY * 0.72, BODY * 0.72, 0.06], '#30384a', [0, 0.53, 0], LACK],
  ['cyl', [0.34, 0.34, 0.1], '#ffffff', [0, 0.57, 0], LACK],
];
const EYE = '#7ae0ff';
/** Gesichter: hungrig (großes Maul), satt (Backen voll), pustend (Schnute). */
const FACES = {
  suck: [
    ['ball', [0.3, 0.36, 0.14], EYE, [-0.36, 0.72, 0.72], { emissive: 0.8, detail: 10 }],
    ['ball', [0.3, 0.36, 0.14], EYE, [0.36, 0.72, 0.72], { emissive: 0.8, detail: 10 }],
    ['ball', [1.1, 0.34, 0.3], '#1d1420', [0, 0.3, 1], { detail: 14 }],
  ],
  warn: [
    ['ball', [0.34, 0.12, 0.14], GOLD, [-0.36, 0.72, 0.72], { emissive: 1, detail: 10 }],
    ['ball', [0.34, 0.12, 0.14], GOLD, [0.36, 0.72, 0.72], { emissive: 1, detail: 10 }],
    ['ball', [0.7], '#ff8a7a', [-0.62, 0.4, 0.8], { detail: 14 }],
    ['ball', [0.7], '#ff8a7a', [0.62, 0.4, 0.8], { detail: 14 }],
  ],
  blow: [
    ['ball', [0.34, 0.12, 0.14], '#7dff9a', [-0.36, 0.72, 0.72], { emissive: 1, detail: 10 }],
    ['ball', [0.34, 0.12, 0.14], '#7dff9a', [0.36, 0.72, 0.72], { emissive: 1, detail: 10 }],
    ['cyl', [0.42, 0.26, 0.4], '#e8574d', [0, 0.36, 1.1], { rot: [Math.PI / 2], detail: 16 }],
  ],
} as const satisfies Record<string, readonly PropPart[]>;
const LAMP: readonly PropPart[] = [['ball', [0.2], GOLD, [], { emissive: 1, detail: 8 }]];
/** Luftring mit Radius 1. */
const WIND: readonly PropPart[] = [
  ['ring', [2, 0.035], '#ffffff', [0, 0.14, 0], { alpha: 0.75, emissive: 0.5, detail: 40 }],
];
const marble = (color: string, glow: number): readonly PropPart[] => [
  ['ball', [0.42], color, [0, 0.21, 0], { finish: 'glanz', emissive: glow, detail: 12 }],
  ['ball', [0.14], '#ffffff', [-0.08, 0.36, -0.1], { emissive: 0.5, detail: 6 }],
];
const WIND_RINGS = 4;

class SaugroboterSog extends KitMinigame<SaugLogic, SaugEvent> {
  private robot: TransformNode | null = null;
  private faces: Record<'suck' | 'warn' | 'blow', TransformNode> | null = null;
  private lamps: TransformNode[] = [];
  private winds: TransformNode[] = [];
  private marbles: NodePool<TransformNode>[] = [];
  private golden: NodePool<TransformNode> | null = null;

  constructor() {
    super(INFO, 'saug', SaugLogic, SaugBot);
  }

  protected async build(stage: MinigameStage, _logic: SaugLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', ARENA, { zoom: 0.74 });
    await buildArena(stage, ARENA, { ort: 'spielzimmer', kulisse: true });
    buildParts(stage, stage.node('teppich'), CARPET, 'teppich', 0);
    await stage.pace();
    this.robot = buildProp(stage, 'saugroboter', ROBOT, 0);
    this.faces = {
      suck: buildProp(stage, 'robotergesicht', FACES.suck, 'hungrig'),
      warn: buildProp(stage, 'robotergesicht', FACES.warn, 'satt', { hidden: true }),
      blow: buildProp(stage, 'robotergesicht', FACES.blow, 'pustet', { hidden: true }),
    };
    this.lamps = Array.from({ length: R.full }, (_, n) =>
      buildProp(stage, 'bauchlampe', LAMP, n, { hidden: true }),
    );
    this.winds = Array.from({ length: WIND_RINGS }, (_, n) =>
      buildProp(stage, 'luftring', WIND, n),
    );
    await stage.pace();
    for (const color of COLORS) {
      this.marbles.push(await propPool(stage, 'murmel', marble(color, 0.1), 7));
    }
    this.golden = await propPool(stage, 'goldmurmel', marble(GOLD, 0.6), 4);
    for (const player of ctx.players) {
      this.figures.set(player.slot, await SlotFigure.create(stage, player, { ringRadius: 0.5 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: SaugLogic): null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    return null;
  }

  protected override status(slot: Slot, logic: SaugLogic) {
    const who = logic.sweeper(slot);
    return who && logic.isOut(who) ? 'eingesaugt!' : undefined;
  }

  protected override banner(logic: SaugLogic) {
    if (logic.robot.mode === 'warn') return 'Gleich platzt er …';
    if (logic.robot.mode === 'blow') return 'Murmelregen!';
    return logic.clock.finale ? 'Turbo-Sog!' : undefined;
  }

  protected onEvent(event: SaugEvent, fx: Sdk.MinigameFx, logic: SaugLogic): void {
    const { x, z } = logic.robot;
    switch (event.type) {
      case 'finale': {
        fx.sound('buzz');
        return;
      }
      case 'drop':
        return;
      case 'warn': {
        fx.sound('tick', { pitch: 0.6 });
        fx.shake(0.12);
        return;
      }
      case 'blow': {
        fx.sound('whoosh');
        fx.burst('confetti', { x, y: 1, z });
        fx.shake(0.3);
        return;
      }
      case 'suck': {
        fx.sound('whoosh', { pitch: 0.6, volume: 0.5 });
        return;
      }
      case 'eaten': {
        fx.sound('pop', { volume: 0.25, pitch: 0.6 });
        return;
      }
      case 'collect': {
        const { marble: found, who } = event;
        fx.sound(found.gold ? 'score' : 'coin', { volume: found.gold ? 1 : 0.45 });
        if (found.gold) fx.burst('sparkle', { x: who.x, y: 1, z: who.z }, GOLD);
        return;
      }
      case 'sucked': {
        fx.sound('lose');
        fx.burst('dust', { x, y: 0.6, z });
        return;
      }
      case 'spat':
        fx.sound('pop');
    }
  }

  protected sync(dt: number, logic: SaugLogic): void {
    const now = logic.clock.time;
    const { x, z, heading, mode, load } = logic.robot;
    const puffed = mode === 'warn' ? 1.14 + Math.sin(now * 40) * 0.03 : 1;
    // Winkel in x/z → Babylon-Drehung um y (vorn ist +Z).
    const turn = Math.PI / 2 - heading;
    for (const node of [this.robot, ...Object.values(this.faces ?? {})]) {
      node?.position.set(x, 0.04, z);
      node?.scaling.setAll(puffed);
      if (node) node.rotation.y = turn;
    }
    for (const [face, node] of Object.entries(this.faces ?? {})) node.setEnabled(face === mode);
    for (const [n, lamp] of this.lamps.entries()) {
      const at = polar(heading + Math.PI + ((n - (R.full - 1) / 2) * Math.PI) / 5.5, 0.6);
      lamp.position.set(x + at.x, 0.66, z + at.z);
      lamp.setEnabled(n < load && mode !== 'blow');
    }
    for (const [n, ring] of this.winds.entries()) {
      const p = (now * (mode === 'suck' ? 0.55 : 1) + n / WIND_RINGS) % 1;
      const reach = mode === 'suck' ? 1 - p : p;
      ring.setEnabled(mode !== 'warn' && !this.over);
      ring.position.set(x, 0, z);
      ring.scaling.set(R.mouth + reach * 3.6, 1, R.mouth + reach * 3.6);
    }
    this.golden?.releaseAll();
    for (const pool of this.marbles) pool.releaseAll();
    for (const item of logic.marbles) {
      const pool = item.gold ? this.golden : this.marbles[item.id % COLORS.length];
      const node = pool?.acquire(item.id);
      node?.position.set(item.x, 0.04, item.z);
      node?.scaling.setAll(Math.min(item.gold ? 1.3 : 1, (now - item.bornAt) / 0.15 + 0.1));
    }
    for (const who of logic.sweepers) this.syncSweeper(who, logic, now, dt);
  }

  private syncSweeper(who: Sweeper, logic: SaugLogic, now: number, dt: number): void {
    const figure = this.figures.get(who.slot);
    const out = logic.isOut(who) && !this.over;
    if (out) {
      // Sitzt oben auf dem Roboter und dreht sich, bis er ausgespuckt wird.
      const { x, z } = logic.robot;
      figure?.place(x, z, now * 8, 0.5);
    } else figure?.place(who.x, who.z, who.heading, 0.04);
    figure?.root.scaling.setAll(out ? 0.6 : 1);
    figure?.show({ stunned: out, moving: isMoving(who) }, dt, this.over);
  }
}

export const saugroboterSog: Sdk.MinigameModule = {
  info: INFO,
  create: () => new SaugroboterSog(),
};
