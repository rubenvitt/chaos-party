/**
 * Stelzenlauf (MG-079) – Ansicht: schräg von hinten über den Gartenweg. Matsch und schiefe Stege
 * ziehen den Läufern entgegen. Über jedem steht eine Wackelanzeige: Die Kugel rollt dorthin, wo es
 * gleich kippt.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  KitMinigame,
  type MinigameStage,
  type PropPart,
  SLOT_COLOR,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { StelzenBot } from './bot.ts';
import { STELZENLAUF_INFO as INFO } from './info.ts';
import {
  STELZEN_RULES as R,
  StelzenLogic,
  type Ground,
  type StelzenEvent,
  type Stilter,
} from './logic.ts';

const PATH = arenaLayout({ form: 'eckig', halfX: 6, halfZ: 7.5 });
const LANE = 2.8;
/** Höhe der Tritte, Sicht nach vorn und hinten (m), Breite des Wegs. */
const STEP = 1.45;
const REACH = 8.6;
const WIDE = 11.4;
const MATT = { finish: 'matt', detail: 12 } as const;
const LACK = { finish: 'lack', detail: 14 } as const;

/** Untergrund der Länge 1 (entlang z), das Spiel streckt ihn. */
const GROUNDS: Readonly<Record<Exclude<Ground, 'wiese'>, readonly PropPart[]>> = {
  matsch: [
    ['box', [WIDE, 0.06, 1], '#6b4a2b', [0, 0.04, 0], { finish: 'glanz' }],
    ...[-4.4, -1.5, 1.2, 4.1].map((x, n): PropPart => {
      return ['ball', [1.2, 0.16, 0.2], '#8a6238', [x, 0.07, n % 2 ? 0.2 : -0.22], MATT];
    }),
  ],
  links: slope(1),
  rechts: slope(-1),
};
/** Schiefer Steg: Die Streifen zeigen bergab. `up` = welche Seite höher liegt. */
function slope(up: 1 | -1): readonly PropPart[] {
  return [
    ['box', [WIDE, 0.12, 1], '#d9a566', [0, 0.2, 0], { ...MATT, rot: [0, 0, up * 0.035] }],
    ...[-4.6, -2.3, 0, 2.3, 4.6].map((x): PropPart => {
      const look = { detail: 3, rot: [0, 0, up * 1.57], scale: [1, 1, 0.3] };
      return ['cyl', [0, 0.9, 0.8], '#8a3b1c', [x, 0.36, 0], look];
    }),
  ];
}
const STILT: readonly PropPart[] = [
  ['cyl', [0.12, 0.12, STEP + 1.1], SLOT_COLOR, [0, (STEP + 1.1) / 2, 0], LACK],
  ['box', [0.3, 0.1, 0.42], '#ffffff', [0, STEP - 0.06, 0], LACK],
  ['ball', [0.2], '#3a3345', [0, 0.08, 0], LACK],
];
/** Wackelanzeige: Schale mit grüner Mitte. */
const GAUGE: readonly PropPart[] = [
  ['box', [2, 0.16, 0.08], '#ffffff', [0, 0, 0], { emissive: 0.4 }],
  ['box', [0.6, 0.18, 0.1], '#4fd66a', [0, 0, -0.01], { emissive: 0.6 }],
  ['box', [0.24, 0.3, 0.1], '#ff3b30', [-1, 0, -0.01], { emissive: 0.6 }],
  ['box', [0.24, 0.3, 0.1], '#ff3b30', [1, 0, -0.01], { emissive: 0.6 }],
];
const BEAD: readonly PropPart[] = [
  ['ball', [0.36], SLOT_COLOR, [0, 0, 0], { ...LACK, emissive: 0.3 }],
];
const GOAL: readonly PropPart[] = [
  ['box', [WIDE, 0.8, 0.16], '#ffffff', [0, 5, 0], LACK],
  ...Array.from({ length: 8 }, (_, n): PropPart => {
    const at = [(n - 3.5) * 1.4, 5 + (n % 2 ? 0.2 : -0.2), 0];
    return ['box', [0.7, 0.4, 0.18], '#1d1410', at];
  }),
  ['cyl', [0.24, 0.3, 5.4], '#e0233d', [-WIDE / 2, 2.7, 0], LACK],
  ['cyl', [0.24, 0.3, 5.4], '#e0233d', [WIDE / 2, 2.7, 0], LACK],
];

interface Walker extends Record<'left' | 'right' | 'gauge' | 'bead', TransformNode> {
  readonly x: number;
  /** Gezeigte Strecke, gleitet hinter den Schritten her. */
  shown: number;
}

class Stelzenlauf extends KitMinigame<StelzenLogic, StelzenEvent> {
  private readonly walkers = new Map<Slot, Walker>();
  private grounds: TransformNode[] = [];
  private goal: TransformNode | null = null;
  private anchor = 0;

  constructor() {
    super(INFO, 'stelzen', StelzenLogic, StelzenBot);
  }

  protected async build(stage: MinigameStage, logic: StelzenLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', PATH, { zoom: 0.72, targetY: 2 });
    await buildArena(stage, PATH, { ort: 'garten', kulisse: true });
    for (const [n, { ground }] of logic.course.entries()) {
      await stage.pace();
      if (ground === 'wiese') continue;
      this.grounds.push(buildProp(stage, 'untergrund', GROUNDS[ground], n, { hidden: true }));
    }
    this.goal = buildProp(stage, 'zielbogen', GOAL, 0, { hidden: true });
    const count = ctx.players.length;
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const x = (index - (count - 1) / 2) * LANE;
      await stage.pace();
      const gauge = buildProp(stage, 'wackelanzeige', GAUGE, slot, { x });
      this.walkers.set(slot, {
        ...{ x, gauge, shown: 0 },
        left: buildProp(stage, 'stelze', STILT, `${String(slot)}l`, { slotColor }),
        right: buildProp(stage, 'stelze', STILT, `${String(slot)}r`, { slotColor }),
        bead: buildProp(stage, 'wackelkugel', BEAD, slot, { parent: gauge, slotColor }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: StelzenLogic): StelzenEvent | null {
    return input.type === 'press' ? logic.tread(slot, input.button === 'a' ? -1 : 1) : null;
  }

  protected override status(slot: Slot, logic: StelzenLogic) {
    const me = logic.stilter(slot);
    if (!me) return undefined;
    if (logic.down(me)) return 'umgekippt';
    if (Math.abs(me.lean) > 0.3) return me.lean < 0 ? 'kippt nach links' : 'kippt n. rechts';
    return logic.ground(me.distance) === 'matsch' ? 'Matsch' : undefined;
  }

  protected onEvent(event: StelzenEvent, fx: Sdk.MinigameFx): void {
    const walker = this.walkers.get(event.slot);
    const z = this.figures.get(event.slot)?.root.position.z ?? 0;
    const at = { x: walker?.x ?? 0, y: 0.3, z };
    switch (event.type) {
      case 'step': {
        const long = event.length > R.stride * 0.8;
        if (event.mud) fx.sound('splash', { volume: 0.25, pitch: 0.7 });
        else fx.sound('tick', { volume: 0.4, pitch: long ? 1.2 : 0.8 });
        if (event.mud) fx.burst('splash', at, '#6b4a2b');
        else if (long) fx.burst('dust', at);
        return;
      }
      case 'fall': {
        fx.sound('fall');
        fx.burst('impact', { ...at, y: 1 });
        fx.shake(0.1);
        return;
      }
      case 'up': {
        fx.sound('pop', { volume: 0.4 });
        return;
      }
      case 'finish': {
        fx.sound('cheer');
        fx.burst('confetti', { ...at, y: 3 });
      }
    }
  }

  protected sync(dt: number, logic: StelzenLogic, stage: MinigameStage): void {
    const { stilters } = logic;
    const mean = stilters.reduce((sum, { distance }) => sum + distance, 0) / stilters.length;
    const first = Math.max(...stilters.map(({ distance }) => distance));
    const want = Math.max(mean + 1.6, first - 4);
    const jump = stage.ctx.testMode || dt === 0;
    this.anchor += (want - this.anchor) * (jump ? 1 : Math.min(1, dt * 3));
    for (const [n, { from, to }] of logic.course.entries()) {
      // Nur den Teil zeigen, der im Bild ist: Vorn und hinten steht Kulisse.
      const [near, far] = [Math.max(from - this.anchor, -REACH), Math.min(to - this.anchor, REACH)];
      const node = this.grounds[n];
      node?.setEnabled(far - near > 0.05);
      if (!node || far <= near) continue;
      node.position.z = (near + far) / 2;
      node.scaling.z = far - near;
    }
    this.goal?.setEnabled(R.course - this.anchor < REACH);
    if (this.goal) this.goal.position.z = R.course - this.anchor;
    for (const who of stilters) this.syncOne(who, logic, jump, dt);
  }

  private syncOne(who: Stilter, logic: StelzenLogic, jump: boolean, dt: number): void {
    const walker = this.walkers.get(who.slot);
    const figure = this.figures.get(who.slot);
    if (!walker || !figure) return;
    const { bead, gauge, left, right, x } = walker;
    walker.shown += (who.distance - walker.shown) * (jump ? 1 : Math.min(1, dt * 9));
    const z = Math.max(-6.4, walker.shown - this.anchor);
    const down = logic.down(who) && !this.over;
    const roll = down ? 0 : -who.lean * 0.75;
    const [sin, cos] = [Math.sin(roll), Math.cos(roll)];
    figure.place(x - sin * STEP, z, 0, down ? 0 : STEP * cos);
    figure.root.rotation.z = roll;
    figure.show({ stunned: down, moving: false }, dt, this.over);
    const since = logic.clock.time - who.stepAt;
    for (const [leg, node] of [
      [-1, left],
      [1, right],
    ] as const) {
      const moved = who.leg === leg ? 1 : -1;
      const lift = who.leg === leg && since < 0.2 ? Math.sin((since / 0.2) * Math.PI) * 0.3 : 0;
      // Umgekippt liegen die Stelzen neben einem.
      node.position.set(x + leg * 0.36 * (down ? 2.2 : 1), down ? 0.12 : lift, z + moved * 0.28);
      node.rotation.set(down ? 1.5 : 0, 0, down ? leg * 0.3 : roll);
    }
    gauge.setEnabled(!down && !this.over);
    gauge.position.set(x, STEP + 3.05, z);
    bead.position.set(who.lean, 0.02, -0.12);
  }
}

export const stelzenlauf: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Stelzenlauf(),
};
