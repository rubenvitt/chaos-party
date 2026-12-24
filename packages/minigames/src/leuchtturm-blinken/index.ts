/**
 * Leuchtturm-Blinken (MG-100) – Ansicht: Badewanne mit vier Gummibooten, hinten der Leuchtturm mit
 * der Signaltafel. Ein Punkt heißt kurz, ein Balken lang. Eigene Antworten bleiben verdeckt, bis der
 * Turm auflöst; dann rücken die Boote vor.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  type KitCamera,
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
import { TurmBot } from './bot.ts';
import { LEUCHTTURM_BLINKEN_INFO as INFO } from './info.ts';
import { TURM_RULES as R, TurmLogic, type Boat, type TurmEvent } from './logic.ts';

const LANE = 2.7;
const TUB = arenaLayout({ form: 'eckig', halfX: 6.4, halfZ: 7 });
const START = -4.6;
const HARBOUR = 4.1;
const LACK = { finish: 'lack', detail: 16 } as const;
const MATT = { finish: 'matt', detail: 14 } as const;
const UP = Math.PI / 2;
const TOWER = { x: 5.4, z: 7.6 } as const;
const BOARD = { x: -0.4, y: 4.7, z: 7.4 } as const;

const WATER: readonly PropPart[] = [
  ['box', [12.9, 0.12, 14.1], '#45b3d6', [0, 0.03, 0], { finish: 'glanz' }],
  // Hafenlinie: gelb-weiße Schwimmleine.
  ...Array.from({ length: 13 }, (_, n): PropPart => {
    return [
      'ball',
      [0.5, 0.36, 0.36],
      n % 2 ? '#ffffff' : '#ffd43b',
      [n - 6, 0.18, HARBOUR + 0.75],
    ];
  }),
];
const LIGHTHOUSE: readonly PropPart[] = [
  ['cyl', [2.7, 3, 0.7], '#6c7a89', [0, 0.35, 0], MATT],
  ['cyl', [2, 2.3, 1.3], '#ffffff', [0, 1.35, 0], LACK],
  ['cyl', [1.8, 2, 1.2], '#e0233d', [0, 2.6, 0], LACK],
  ['cyl', [1.6, 1.8, 1.2], '#ffffff', [0, 3.8, 0], LACK],
  ['cyl', [2.1, 2.1, 0.2], '#2b3a4a', [0, 4.5, 0], LACK],
  ['cyl', [0, 1.9, 0.9], '#e0233d', [0, 6.35, 0], LACK],
];
const LAMP_OFF: readonly PropPart[] = [['cyl', [1.2, 1.2, 1.3], '#4b5563', [0, 5.25, 0], LACK]];
const LAMP_ON: readonly PropPart[] = [
  ['cyl', [1.25, 1.25, 1.3], '#fff3a0', [0, 5.25, 0], { ...LACK, emissive: 1 }],
  ['ball', [2.7], '#ffe45c', [0, 5.25, 0], { alpha: 0.35, emissive: 1, detail: 16 }],
];
const FOG: readonly PropPart[] = [
  ['ball', [1.9, 1.5, 1.4], '#d5dde6', [-0.7, 0, 0], { ...MATT, alpha: 0.95 }],
  ['ball', [2.1, 1.8, 1.4], '#e8eef4', [0.3, 0.3, -0.2], { ...MATT, alpha: 0.95 }],
  ['ball', [1.6, 1.3, 1.4], '#d5dde6', [1.2, -0.1, 0], { ...MATT, alpha: 0.95 }],
];
const PANEL: readonly PropPart[] = [
  ['box', [8, 2.4, 0.2], '#16324a', [0, 0, 0.25], MATT],
  ['box', [8.3, 0.2, 0.34], '#ffffff', [0, 1.2, 0.2], LACK],
  ['box', [8.3, 0.2, 0.34], '#ffffff', [0, -1.2, 0.2], LACK],
  ['box', [0.24, 4, 0.24], '#ffffff', [-3.6, -3, 0.35], LACK],
  ['box', [0.24, 4, 0.24], '#ffffff', [3.6, -3, 0.35], LACK],
];
const GLOW = { finish: 'lack', detail: 20, emissive: 0.9 } as const;
const DOT: readonly PropPart[] = [
  ['cyl', [0.62, 0.62, 0.12], '#ffe45c', [0, 0, 0], { ...GLOW, rot: [UP] }],
];
const BAR: readonly PropPart[] = [['box', [1.25, 0.46, 0.12], '#ffe45c', [0, 0, 0], GLOW]];
/** Kleiner Zählpunkt: ein Zeichen war da, aber nicht welches. */
const PIP: readonly PropPart[] = [
  ['cyl', [0.26, 0.26, 0.1], '#7fa8c9', [0, 0, 0], { ...LACK, rot: [UP], detail: 12 }],
];
const DINGHY: readonly PropPart[] = [
  ['ring', [1.75, 0.55], SLOT_COLOR, [0, 0.24, 0], { ...LACK, detail: 24 }],
  ['disc', [1.4], '#f4f4f4', [0, 0.2, 0], { detail: 20 }],
];
/** Lämpchen am Heck: gegebene Antworten, beim Auflösen grün oder rot. */
const bulb = (color: string, emissive: number): readonly PropPart[] => [
  ['ball', [0.36], color, [0, 0, 0], { ...LACK, detail: 10, emissive }],
];
const BULBS = {
  gegeben: bulb('#ffffff', 0.6),
  richtig: bulb('#37d36a', 0.8),
  falsch: bulb('#e0233d', 0.4),
} as const;
type Bulb = keyof typeof BULBS;

class LeuchtturmBlinken extends KitMinigame<TurmLogic, TurmEvent> {
  private view: KitCamera | null = null;
  private lamp: { on: TransformNode; off: TransformNode; fog: TransformNode } | null = null;
  private pools: Record<'dot' | 'bar' | 'pip' | Bulb, NodePool<TransformNode>> | null = null;
  private readonly dinghies = new Map<Slot, TransformNode>();
  private readonly reached = new Map<Slot, number>();

  constructor() {
    super(INFO, 'leuchtturm', TurmLogic, TurmBot);
  }

  protected async build(stage: MinigameStage, _logic: TurmLogic, ctx: Sdk.MinigameContext) {
    this.view = createCamera(stage, 'verfolger', TUB, { zoom: 1.32, targetY: 2.7 });
    await buildArena(stage, TUB, { ort: 'bad', kulisse: true });
    buildProp(stage, 'wanne', WATER, 0);
    buildProp(stage, 'leuchtturm', LIGHTHOUSE, 0, TOWER);
    this.lamp = {
      on: buildProp(stage, 'leuchtfeuer', LAMP_ON, 0, { ...TOWER, hidden: true }),
      off: buildProp(stage, 'lampe', LAMP_OFF, 0, TOWER),
      fog: buildProp(stage, 'nebel', FOG, 0, { ...TOWER, y: 5.2, hidden: true }),
    };
    await stage.pace();
    buildProp(stage, 'signaltafel', PANEL, 0, { x: BOARD.x, y: BOARD.y, z: BOARD.z });
    this.pools = {
      dot: await propPool(stage, 'punkt', DOT, R.answers),
      bar: await propPool(stage, 'balken', BAR, R.answers),
      pip: await propPool(stage, 'zaehlpunkt', PIP, 8),
      gegeben: await propPool(stage, 'antwortlicht', BULBS.gegeben, ctx.players.length * R.answers),
      richtig: await propPool(stage, 'trefferlicht', BULBS.richtig, ctx.players.length * R.answers),
      falsch: await propPool(stage, 'fehlerlicht', BULBS.falsch, ctx.players.length * R.answers),
    };
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      this.dinghies.set(slot, buildProp(stage, 'gummiboot', DINGHY, slot, { slotColor }));
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: TurmLogic): TurmEvent | null {
    if (input.type !== 'press') return null;
    return logic.answer(slot, input.button === 'a' ? 'kurz' : 'lang');
  }

  protected override status(slot: Slot, logic: TurmLogic) {
    const boat = logic.boat(slot);
    const { phase } = logic.rounds;
    if (phase === 'fragen') return `${boat?.answers.length ?? 0} gewagt`;
    const gain = boat?.gain ?? 0;
    return phase === 'loesen' ? `${gain < 0 ? gain : `+${gain}`} m` : undefined;
  }

  protected override banner({ rounds }: TurmLogic) {
    if (rounds.phase === 'zeigen') return 'Seht genau hin!';
    return rounds.phase === 'fragen' ? 'Und weiter?' : undefined;
  }

  protected onEvent(event: TurmEvent, fx: Sdk.MinigameFx): void {
    if (event.type === 'phase') {
      if (event.phase === 'fragen') fx.sound('go');
      return;
    }
    if (event.type === 'blink') {
      if (event.fog) {
        fx.sound('whoosh', { volume: 0.25, pitch: 0.6 });
        return;
      }
      const long = event.sign === 'lang';
      fx.sound(long ? 'buzz' : 'tick', { volume: 0.5, pitch: long ? 1.4 : 1.2 });
      return;
    }
    // Für alle gleich, damit niemand hört, was die anderen blinken.
    if (event.type === 'answer') {
      fx.sound('tick', { volume: 0.3 });
      return;
    }
    const { boat, gain } = event;
    const { slot } = boat;
    const at = this.dinghies.get(slot)?.position;
    const spot = { x: at?.x ?? 0, y: 0.6, z: at?.z ?? 0 };
    if (gain <= 0) {
      fx.burst('smoke', spot, '#d5dde6');
      return;
    }
    fx.sound('splash', { volume: 0.3, pitch: 0.8 + boat.gain * 0.06 });
    fx.burst(gain > 1 ? 'confetti' : 'splash', spot, this.figures.get(slot)?.player.color);
  }

  protected sync(dt: number, logic: TurmLogic): void {
    const { pools, lamp } = this;
    if (!pools || !lamp) return;
    for (const pool of Object.values(pools)) pool.releaseAll();
    const { phase } = logic.rounds;
    const solving = phase === 'loesen' || (phase === 'ende' && logic.solution.length > 0);
    const { glowing } = logic;
    const fog = glowing !== null && logic.fogged.has(glowing);
    const { solved } = logic;
    const lit = (glowing !== null && !fog) || (solving && solved < R.answers);
    lamp.on.setEnabled(lit);
    lamp.off.setEnabled(!lit);
    lamp.fog.setEnabled(fog);
    const put = (kind: 'dot' | 'bar' | 'pip', key: number, x: number, y: number) => {
      pools[kind].acquire(key).position.set(BOARD.x + x, BOARD.y + y, BOARD.z);
    };
    const { shown } = logic;
    if (phase === 'zeigen' || phase === 'fragen') {
      for (let n = 0; n < logic.blinked; n++) put('pip', n, (n - (shown - 1) / 2) * 0.8, -0.8);
    }
    // Immer nur das Zeichen, das gerade leuchtet; im Nebel gar keines.
    if (glowing !== null && !fog) put(logic.signs[glowing] === 'kurz' ? 'dot' : 'bar', 0, 0, 0.25);
    if (solving) {
      for (const [n, sign] of logic.solution.slice(0, solved).entries()) {
        put(sign === 'kurz' ? 'dot' : 'bar', n, (n - 2) * 1.5, 0.1);
      }
    }
    for (const [index, boat] of logic.boats.entries())
      this.syncBoat(boat, index, logic, dt, solving);
    this.view?.follow(
      [...this.dinghies.values()].map(({ position: { x, z } }) => ({ x, z: z + 3.4 })),
      dt,
    );
  }

  private syncBoat(boat: Boat, index: number, logic: TurmLogic, dt: number, solving: boolean) {
    const { slot } = boat;
    const goal = Math.min(1.08, logic.board.get(slot) / R.goal);
    const before = this.reached.get(slot) ?? 0;
    const still = this.ctx?.testMode === true || dt === 0;
    const at = still ? goal : before + (goal - before) * Math.min(1, dt * 2.2);
    this.reached.set(slot, at);
    const x = (index - (logic.boats.length - 1) / 2) * LANE;
    const z = START + (HARBOUR - START) * at;
    const bob = Math.sin(logic.clock.time * 2.2 + index * 1.7);
    const dinghy = this.dinghies.get(slot);
    dinghy?.position.set(x, 0.08 + bob * 0.05, z);
    dinghy?.rotation.set(-(goal - at) * 0.7, 0, bob * 0.04);
    for (let n = 0; n < boat.answers.length; n++) {
      const kind: Bulb =
        solving && n < logic.solved ? (boat.hits[n] ? 'richtig' : 'falsch') : 'gegeben';
      this.pools?.[kind].acquire(slot * 10 + n).position.set(x + (n - 2) * 0.4, 0.62, z - 0.95);
    }
    const figure = this.figures.get(slot);
    figure?.place(x, z, solving ? Math.PI : 0, 0.18 + bob * 0.05);
    figure?.show(
      { stunned: solving && boat.hits[logic.solved - 1] === false, moving: false },
      dt,
      this.over,
    );
  }
}

export const leuchtturmBlinken: Sdk.MinigameModule = {
  info: INFO,
  create: () => new LeuchtturmBlinken(),
};
