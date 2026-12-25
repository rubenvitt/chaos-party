/**
 * Kipppunkt (MG-220) – Ansicht: Prüfstände nebeneinander von der Seite. Auf jedem Brett liegt dasselbe
 * krumme Ding, darunter wandert ein Keil. Beim Auflösen fallen die Stützen weg: Was gut liegt, bleibt
 * ruhig, knapp daneben schaukelt es lange, sonst rutscht alles herunter.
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
import { KippBot } from './bot.ts';
import { KIPPPUNKT_INFO as INFO } from './info.ts';
import { KIPP_RULES as R, KippLogic, ODDITIES, type KippEvent, type Tester } from './logic.ts';

const TABLE = arenaLayout({ form: 'eckig', halfX: 9.6, halfZ: 2.6 });
const LACK = { finish: 'lack', detail: 14 } as const;
const MATT = { finish: 'matt', detail: 12 } as const;
const METAL = { finish: 'metall', detail: 14 } as const;
/** Höhe des Bretts und Abstand der Prüfstände. */
const BOARD_Y = 1.85;
const GAP = 4.7;

const BENCH: readonly PropPart[] = [
  ['box', [3.5, 0.5, 1.4], '#6b4428', [0, 0.25, 0], MATT],
  ['box', [3.5, 0.08, 1.42], SLOT_COLOR, [0, 0.52, 0], LACK],
];
const BOARD: readonly PropPart[] = [
  ['box', [3.3, 0.12, 0.9], '#ffe066', [0, -0.06, 0], LACK],
  ...Array.from({ length: 13 }, (_, n): PropPart => {
    const long = n % 6 === 0;
    return [
      'box',
      [0.04, 0.1, 0.05],
      '#5c3a1e',
      [(n - 6) * 0.25, long ? -0.05 : -0.03, -0.46],
      MATT,
    ];
  }),
];
const WEDGE: readonly PropPart[] = [
  [
    'cyl',
    [0.1, 0.9, BOARD_Y - 0.68],
    '#e03131',
    [0, 0, 0],
    { ...LACK, detail: 4, rot: [0, Math.PI / 4] },
  ],
];
const POST: readonly PropPart[] = [
  ['cyl', [0.16, 0.16, BOARD_Y - 0.68], '#adb5bd', [-1.55, 0, 0], METAL],
  ['cyl', [0.16, 0.16, BOARD_Y - 0.68], '#adb5bd', [1.55, 0, 0], METAL],
];
const IRON = '#343a40';

interface Bench {
  readonly x: number;
  readonly board: TransformNode;
  readonly things: readonly TransformNode[];
  readonly wedge: TransformNode;
  readonly posts: TransformNode;
}

class Kipppunkt extends KitMinigame<KippLogic, KippEvent> {
  private readonly benches = new Map<Slot, Bench>();

  constructor() {
    super(INFO, 'kipp', KippLogic, KippBot);
  }

  protected async build(stage: MinigameStage, _logic: KippLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'seite', TABLE, { zoom: 0.66, targetY: 2.2 });
    await buildArena(stage, TABLE, { ort: 'kueche', kulisse: true });
    for (const [index, player] of ctx.players.entries()) {
      const { color: slotColor, slot } = player;
      const x = (index - (ctx.players.length - 1) / 2) * GAP + 0.35;
      await stage.pace();
      buildProp(stage, 'pruefstand', BENCH, slot, { x, slotColor });
      const board = buildProp(stage, 'brett', BOARD, slot);
      const things: TransformNode[] = [];
      for (const [n, { color, lumps }] of ODDITIES.entries()) {
        await stage.pace();
        const parts = lumps.map(({ h, iron, w, x: at, y }): PropPart => {
          const size = [w, h, Math.min(w, h, 0.8)];
          return iron
            ? ['box', size, IRON, [at, y, 0], METAL]
            : ['ball', [w * 1.12, h, size[2] ?? h], color, [at, y, 0], LACK];
        });
        things.push(
          buildProp(stage, 'krummes-ding', parts, `${String(slot)}-${String(n)}`, {
            parent: board,
            hidden: true,
          }),
        );
      }
      const middle = 0.56 + (BOARD_Y - 0.68) / 2;
      this.benches.set(slot, {
        x,
        board,
        things,
        wedge: buildProp(stage, 'keil', WEDGE, slot, { x, y: middle }),
        posts: buildProp(stage, 'stuetze', POST, slot, { x, y: middle }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player, { ringRadius: 0.45 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: KippLogic): KippEvent | null {
    return input.type === 'press' && input.button === 'a' ? logic.stop(slot) : null;
  }

  protected override status(slot: Slot, logic: KippLogic) {
    const tester = logic.tester(slot);
    if (!tester) return undefined;
    if (logic.rounds.phase === 'loesen')
      return tester.gain > 0 ? `+${String(tester.gain)}` : 'gekippt';
    return tester.stop === null ? undefined : 'steht ✓';
  }

  protected override banner({ factor, oddity, rounds }: KippLogic) {
    if (rounds.phase === 'loesen') return 'Hält es?';
    if (rounds.phase === 'warten' || !oddity) return undefined;
    const iron = oddity.lumps.some((part) => part.iron) ? ' mit Eisen' : '';
    return `${oddity.name}${iron}${factor > 1 ? ', doppelt' : ''}!`;
  }

  protected onEvent(event: KippEvent, fx: Sdk.MinigameFx, logic: KippLogic): void {
    if (event.type === 'stop') {
      fx.sound('bump', { volume: 0.5 });
      return;
    }
    if (event.type === 'phase') {
      if (event.phase === 'zeigen') fx.sound('pop');
      if (event.phase === 'loesen') fx.sound('whoosh', { volume: 0.4 });
      return;
    }
    const { off, slot } = event.tester;
    const bench = this.benches.get(slot);
    const at = { x: bench?.x ?? 0, y: BOARD_Y + 0.9, z: -0.6 };
    if (Math.abs(off) <= R.steady) fx.burst('confetti', at, this.figures.get(slot)?.player.color);
    else if (Math.abs(off) > R.wobble) fx.sound('fall', { volume: 0.4 });
    else if (logic.factor > 1) fx.burst('sparkle', at);
  }

  protected sync(dt: number, logic: KippLogic): void {
    for (const tester of logic.testers) this.syncBench(tester, logic, dt);
  }

  private syncBench(tester: Tester, logic: KippLogic, dt: number): void {
    const bench = this.benches.get(tester.slot);
    if (!bench) return;
    const now = logic.clock.time;
    const { phase } = logic.rounds;
    const solving = phase === 'loesen' || phase === 'ende';
    const wedge = tester.stop ?? logic.wedgeAt(now);
    const t = solving ? logic.rounds.since(now) : 0;
    const lean = solving ? leanAt(tester.off, t) : 0;
    bench.wedge.position.x = bench.x + wedge;
    bench.posts.setEnabled(!solving);
    // Das Brett dreht sich um die Spitze des Keils.
    bench.board.position.set(
      bench.x + wedge - Math.cos(lean) * wedge,
      BOARD_Y - Math.sin(lean) * wedge,
      0,
    );
    bench.board.rotation.z = lean;
    const falls = solving && Math.abs(tester.off) > R.wobble;
    const slide = falls ? Math.max(0, t - 0.35) : 0;
    for (const [n, node] of bench.things.entries()) {
      node.setEnabled(n === logic.thing && phase !== 'warten');
      const drop = phase === 'zeigen' ? (1 - logic.rounds.share(now)) ** 2 * 3 : 0;
      // Abwärts rutschen und dabei vom Brett kullern.
      const way = tester.off > 0 ? -1 : 1;
      node.position.set(way * slide * slide * 2.4, drop - Math.max(0, slide - 0.55) * 2.2, 0);
      node.rotation.set(0, logic.flip > 0 ? 0 : Math.PI, 0);
    }
    const figure = this.figures.get(tester.slot);
    figure?.place(bench.x - 2.3, -0.9, solving ? Math.PI : 1.9);
    const steady = solving && Math.abs(tester.off) <= R.steady;
    figure?.show(
      { stunned: falls && t > 0.6, dashing: steady && t > 0.6, moving: false },
      dt,
      this.over,
    );
  }
}

/** Neigung des Bretts: ruhig, lang schaukelnd oder ganz umgekippt. Keil zu weit rechts, links fällt. */
function leanAt(off: number, t: number): number {
  const way = Math.sign(off);
  const gap = Math.abs(off);
  if (gap <= R.steady) return Math.sin(t * 9) * 0.07 * Math.exp(-t * 3.2);
  if (gap <= R.wobble)
    return way * 0.06 + Math.sin(t * 5.5) * (0.1 + gap * 0.5) * Math.exp(-t * 0.35);
  return way * Math.min(0.42, t * t * (1.4 + gap));
}

export const kipppunkt: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Kipppunkt(),
};
