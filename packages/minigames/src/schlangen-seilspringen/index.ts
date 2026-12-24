/**
 * Schlangen-Seilspringen (MG-034) – Ansicht: von der Seite, alle stehen in einer Reihe. Die Schlange
 * schwingt an zwei Igeln als Springseil im Kreis; hält sie oben inne, zittert sie vor Vergnügen.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildParts,
  buildProp,
  createCamera,
  KitMinigame,
  type MinigameStage,
  type PropPart,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { SeilBot } from './bot.ts';
import { SCHLANGEN_SEILSPRINGEN_INFO as INFO } from './info.ts';
import { SeilLogic, type SeilEvent, type Jumper } from './logic.ts';

const LAWN = arenaLayout({ form: 'eckig', halfX: 6.6, halfZ: 2.6 });
/** Drehachse, halbe Länge und Bauch des Seils. */
const AXIS = 2.15;
const HALF = 5.6;
const BELLY = 2;
const GREEN = '#58b947';
const DARK = '#2f7d32';
const MATT = { finish: 'matt', detail: 16 } as const;
const LACK = { finish: 'lack', detail: 12 } as const;

/** Bauch der Schlange an der Stelle `t` (−1 bis 1): in der Mitte flach, damit alle gleich springen. */
const belly = (t: number) => -BELLY * (1 - t ** 6);
const SEGMENTS = 22;
const SNAKE: readonly PropPart[] = [
  ...Array.from({ length: SEGMENTS + 1 }, (_, n): PropPart => {
    // An den Enden dichter, dort steigt der Bogen steil.
    const t = Math.sin(((n / SEGMENTS) * 2 - 1) * (Math.PI / 2));
    const size = [0.72, 0.3, 0.3];
    const steep = Math.atan(-BELLY * -6 * t ** 5 * (1 / HALF));
    const color = n % 3 === 0 ? '#ffd43b' : n % 2 ? GREEN : DARK;
    return ['ball', size, color, [t * HALF, belly(t), 0], { ...LACK, rot: [0, 0, steep] }];
  }),
];
const HEAD: readonly PropPart[] = [
  ['ball', [0.8, 0.55, 0.6], GREEN, [0, 0, 0], LACK],
  ...[-0.17, 0.17].flatMap((z): PropPart[] => [
    ['ball', [0.24], '#ffffff', [0.12, 0.26, z], LACK],
    ['ball', [0.12], '#1d1410', [0.2, 0.3, z - 0.05], LACK],
  ]),
  ['box', [0.4, 0.03, 0.08], '#e0233d', [0.55, -0.06, 0], LACK],
];
/** Zwei Igel auf Baumstümpfen halten das Seil. */
const HOLDERS: readonly PropPart[] = [
  ...[-1, 1].flatMap((side): PropPart[] => {
    const x = side * (HALF + 0.55);
    return [
      ['cyl', [1, 1.2, 1.2], '#8a5a3c', [x, 0.6, 0], MATT],
      ['cyl', [0.9, 0.9, 0.05], '#e0b57c', [x, 1.22, 0], MATT],
      ['ball', [0.95, 0.95, 0.95], '#6b4428', [x + side * 0.12, 1.75, 0], MATT],
      ['ball', [0.55, 0.6, 0.6], '#f0c890', [x - side * 0.22, 1.72, -0.1], MATT],
      ['ball', [0.13], '#1d1410', [x - side * 0.5, 1.72, -0.18], LACK],
      ['ball', [0.1], '#1d1410', [x - side * 0.36, 1.9, -0.34], LACK],
    ];
  }),
  ['box', [HALF * 2, 0.02, 0.16], '#ffffff', [0, 0.02, 0], MATT],
];

class SchlangenSeilspringen extends KitMinigame<SeilLogic, SeilEvent> {
  private props: Record<'snake' | 'head', TransformNode> | null = null;

  constructor() {
    super(INFO, 'seil', SeilLogic, SeilBot);
  }

  protected async build(stage: MinigameStage, _logic: SeilLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'seite', LAWN, { zoom: 0.68, targetY: 2.3 });
    await buildArena(stage, LAWN, { ort: 'garten', kulisse: true });
    buildParts(stage, stage.node('igel'), HOLDERS, 'igel', 0);
    await stage.pace();
    this.props = {
      snake: buildProp(stage, 'seilschlange', SNAKE, 0, { y: AXIS }),
      head: buildProp(stage, 'schlangenkopf', HEAD, 0, { x: HALF + 0.2, y: AXIS + 0.35, z: -0.55 }),
    };
    for (const player of ctx.players) {
      this.figures.set(player.slot, await SlotFigure.create(stage, player, { ringRadius: 0.5 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: SeilLogic): SeilEvent | null {
    return input.type === 'press' && input.button === 'a' ? logic.jump(slot) : null;
  }

  protected override status(slot: Slot, logic: SeilLogic) {
    const streak = logic.jumper(slot)?.streak ?? 0;
    return streak >= 3 ? `${String(streak)} in Serie` : undefined;
  }

  protected override banner(logic: SeilLogic) {
    return logic.paused ? 'Warte …' : undefined;
  }

  protected onEvent(event: SeilEvent, fx: Sdk.MinigameFx, logic: SeilLogic): void {
    switch (event.type) {
      case 'swing': {
        fx.sound('whoosh', { volume: 0.45, pitch: 0.8 + logic.clock.time / 90 });
        return;
      }
      case 'feint': {
        fx.sound('buzz', { volume: 0.35, pitch: 1.6 });
        return;
      }
      case 'jump': {
        fx.sound('pop', { volume: 0.25, pitch: 1.3 });
        return;
      }
      case 'clear': {
        if (event.perfect || event.feint) fx.burst('sparkle', this.spot(event.who, logic, 1.6));
        fx.sound(event.feint ? 'coin' : 'tick', { volume: event.perfect ? 0.6 : 0.3 });
        return;
      }
      case 'trip': {
        fx.sound('hit', { volume: 0.5 });
        fx.burst('stars', this.spot(event.who, logic, 1));
        fx.shake(0.1);
      }
    }
  }

  private spot(who: Jumper, logic: SeilLogic, y: number) {
    const count = logic.jumpers.length;
    return { x: (logic.jumpers.indexOf(who) - (count - 1) / 2) * 2, y, z: 0 };
  }

  protected sync(dt: number, logic: SeilLogic): void {
    const now = logic.clock.time;
    if (this.props) {
      const { snake, head } = this.props;
      const giggle = logic.paused ? Math.sin(now * 45) * 0.05 : 0;
      // Unten bei 0; nach vorn (zur Kamera) hoch und hinten wieder herunter.
      snake.rotation.x = logic.angle * Math.PI * 2 + giggle;
      head.rotation.z = Math.sin(now * (logic.paused ? 30 : 4)) * 0.15;
    }
    for (const who of logic.jumpers) {
      const figure = this.figures.get(who.slot);
      const { x } = this.spot(who, logic, 0);
      const height = logic.height(who);
      figure?.place(x, 0, Math.PI, height * 1.15);
      const stunned = now < who.trippedUntil;
      figure?.show({ stunned, moving: false, dashing: height > 0 }, dt, this.over);
    }
  }
}

export const schlangenSeilspringen: Sdk.MinigameModule = {
  info: INFO,
  create: () => new SchlangenSeilspringen(),
};
