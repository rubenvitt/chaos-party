/**
 * Specht-Trommel (MG-031) – Ansicht: feste Bühne im Wald. Hinten der Baum mit dem Specht, davor
 * das Notenbrett (gelb = einmal, blau mit zwei Punkten = doppelt) und je Person ein hohler Stamm.
 * Ein Zeiger wandert beim Nachklopfen über das Brett.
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
  SLOT_COLOR,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { SpechtBot } from './bot.ts';
import { SPECHT_TROMMEL_INFO as INFO } from './info.ts';
import { SPECHT_RULES as R, SpechtLogic, type SpechtEvent, type Drummer } from './logic.ts';

const STAGE = arenaLayout({ form: 'eckig', halfX: 6, halfZ: 3.4 });
const BARK = '#7a5230';
const WOOD = '#e0b57c';
const SINGLE = '#ffd43b';
const DOUBLE = '#3f8fe8';
const GOLD = '#ffc21f';
const MATT = { finish: 'matt', detail: 16 } as const;
const LACK = { finish: 'lack', detail: 16 } as const;
/** Notenbrett: linker Rand der ersten Note, Abstand je Schlag, Höhe. */
const BOARD = { left: -0.7, beat: 1.25, y: 4, z: 1.5 };

const TREE: readonly PropPart[] = [
  ['cyl', [2, 2.7, 7], BARK, [-3.6, 3.5, 2.6], MATT],
  ['ball', [5.4, 3, 4], '#4f9a3a', [-3.8, 7.6, 3], MATT],
  ['ball', [3.6, 2.2, 3], '#6fbf4a', [-1.8, 7.9, 3.2], MATT],
  ['disc', [0.9], '#4a2f1c', [-2.65, 4, 1.7], { rot: [-Math.PI / 2, 0.75], detail: 20 }],
  // Notenbrett an zwei Pfosten.
  ['box', [6.4, 1.7, 0.16], WOOD, [1.4, BOARD.y, BOARD.z + 0.14], MATT],
  ['box', [6.7, 0.18, 0.24], BARK, [1.4, BOARD.y + 0.9, BOARD.z + 0.12], MATT],
  ['box', [6.7, 0.18, 0.24], BARK, [1.4, BOARD.y - 0.9, BOARD.z + 0.12], MATT],
  ['cyl', [0.26, 0.3, 4], BARK, [-1.5, 1.8, BOARD.z + 0.3], MATT],
  ['cyl', [0.26, 0.3, 4], BARK, [4.3, 1.8, BOARD.z + 0.3], MATT],
];
/** Specht, schaut nach +X zum Notenbrett; der Schnabel ist die Spitze. */
const BIRD: readonly PropPart[] = [
  ['ball', [0.75, 1.15, 0.75], '#2b2f3a', [0, 0, 0], LACK],
  ['ball', [0.5, 0.8, 0.6], '#fffaf0', [0.18, -0.05, 0], LACK],
  ['ball', [0.62], '#fffaf0', [0.12, 0.75, 0], LACK],
  ['ball', [0.6, 0.36, 0.5], '#e0233d', [0.02, 1.02, 0], LACK],
  ['ball', [0.13], '#1d1410', [0.36, 0.82, -0.2], LACK],
  ['cyl', [0, 0.17, 0.6], '#ffb347', [0.66, 0.74, 0], { ...LACK, rot: [0, 0, -Math.PI / 2] }],
];
const DRUM: readonly PropPart[] = [
  ['cyl', [0.95, 0.95, 1.7], BARK, [0, 0.5, 0], { ...MATT, rot: [0, 0, Math.PI / 2] }],
  ...[-1, 1].flatMap((side): PropPart[] => [
    ['cyl', [0.8, 0.8, 0.06], WOOD, [side * 0.84, 0.5, 0], { ...MATT, rot: [0, 0, Math.PI / 2] }],
    ['ring', [0.98, 0.12], SLOT_COLOR, [side * 0.6, 0.5, 0], { ...LACK, rot: [0, 0, Math.PI / 2] }],
  ]),
  ['box', [0.7, 0.05, 0.4], '#3a2415', [0, 0.97, 0], MATT],
];
const note = (dots: readonly number[], color: string): readonly PropPart[] => [
  ['cyl', [0.72, 0.72, 0.12], color, [0, 0, 0], { ...LACK, rot: [Math.PI / 2], emissive: 0.35 }],
  ...dots.map((x): PropPart => {
    return ['ball', [0.2], '#1d1410', [x, 0, -0.08], { detail: 10 }];
  }),
];
const POINTER: readonly PropPart[] = [
  ['box', [0.1, 1.5, 0.08], '#e0233d', [0, 0, 0], { ...LACK, emissive: 0.5 }],
  ['cyl', [0.44, 0, 0.4], '#e0233d', [0, 0.95, 0], { ...LACK, emissive: 0.5, detail: 3 }],
];

class SpechtTrommel extends KitMinigame<SpechtLogic, SpechtEvent> {
  private props: Record<'bird' | 'pointer', TransformNode> | null = null;
  private notes: Record<'a' | 'b', TransformNode[]> = { a: [], b: [] };
  private readonly drums = new Map<Slot, TransformNode>();
  private peckAt = -1;

  constructor() {
    super(INFO, 'specht', SpechtLogic, SpechtBot);
  }

  protected async build(stage: MinigameStage, _logic: SpechtLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', STAGE, {
      position: { x: 0, y: 4.6, z: -12.2 },
      target: { x: 0, y: 3.1, z: 0.4 },
    });
    await buildArena(stage, STAGE, { ort: 'wald', kulisse: true });
    buildParts(stage, stage.node('baum'), TREE, 'baum', 0);
    await stage.pace();
    this.props = {
      bird: buildProp(stage, 'specht', BIRD, 0, { x: -2.35, y: 4, z: 1 }),
      pointer: buildProp(stage, 'taktzeiger', POINTER, 0, { hidden: true }),
    };
    const spare = (kind: 'a' | 'b', parts: readonly PropPart[]) =>
      Array.from({ length: R.maxNotes }, (_, n) => {
        return buildProp(stage, 'note', parts, `${kind}${String(n)}`, { hidden: true });
      });
    this.notes = { a: spare('a', note([0], SINGLE)), b: spare('b', note([-0.15, 0.15], DOUBLE)) };
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const x = this.spot(index, ctx.players.length);
      this.drums.set(slot, buildProp(stage, 'trommelstamm', DRUM, slot, { x, z: -1.5, slotColor }));
      this.figures.set(slot, await SlotFigure.create(stage, player, { ringRadius: 0.55 }));
    }
  }

  private spot(index: number, count: number): number {
    return (index - (count - 1) / 2) * 2.7;
  }

  protected input(slot: Slot, input: MinigameInput, logic: SpechtLogic): SpechtEvent | null {
    return input.type === 'press' ? logic.press(slot, input.button) : null;
  }

  protected override status(slot: Slot, logic: SpechtLogic) {
    return (logic.drummer(slot)?.blockedUntil ?? 0) > logic.clock.time ? 'Splitter!' : undefined;
  }

  protected override banner(logic: SpechtLogic) {
    if (logic.phrase.notes.length === 0) return undefined;
    const golden = logic.phrase.worth > 1 ? ' Gold ×4!' : '';
    return `${logic.echo ? 'Nachklopfen!' : 'Zuhören …'}${golden}`;
  }

  protected onEvent(event: SpechtEvent, fx: Sdk.MinigameFx, logic: SpechtLogic): void {
    switch (event.type) {
      case 'call': {
        this.peckAt = logic.clock.time;
        fx.sound('tick', { pitch: event.kind === 'a' ? 1 : 1.5 });
        // Doppelschlag: zwei Töne in einem, dafür höher und lauter.
        if (event.kind === 'b') fx.sound('pop', { volume: 0.6, pitch: 1.5 });
        return;
      }
      case 'echo': {
        fx.sound('go', { volume: 0.4 });
        return;
      }
      case 'knock': {
        const perfect = event.grade === 'perfect';
        fx.sound('bump', { volume: perfect ? 0.7 : 0.4, pitch: event.kind === 'a' ? 1 : 1.5 });
        if (perfect) fx.burst('sparkle', this.above(event.slot, 1.2), GOLD);
        return;
      }
      case 'splinter': {
        fx.sound('hit', { volume: 0.5, pitch: 0.8 });
        fx.burst('dust', this.above(event.slot, 1), WOOD);
        return;
      }
      case 'clean': {
        fx.sound('coin');
        fx.burst('stars', this.above(event.slot, 2.4), GOLD);
      }
    }
  }

  private above(slot: Slot, y: number) {
    const at = this.drums.get(slot)?.position;
    return { x: at?.x ?? 0, y, z: at?.z ?? 0 };
  }

  protected sync(dt: number, logic: SpechtLogic): void {
    const now = logic.clock.time;
    const { notes, echoAt, beatS } = logic.phrase;
    for (const kind of ['a', 'b'] as const) {
      for (const [index, node] of this.notes[kind].entries()) {
        const entry = notes[index];
        const visible = entry?.kind === kind && index < logic.called && !this.over;
        node.setEnabled(visible);
        if (!entry || !visible) continue;
        const near = Math.max(0, 1 - Math.abs(now - logic.noteAt(index)) / 0.2);
        node.position.set(BOARD.left + entry.beat * BOARD.beat, BOARD.y, BOARD.z - 0.05);
        node.scaling.setAll((logic.phrase.worth > 1 ? 1.2 : 1) + near * 0.35);
      }
    }
    if (this.props) {
      const { bird, pointer } = this.props;
      const peck = Math.max(0, 1 - (now - this.peckAt) / 0.16);
      bird.rotation.z = this.peckAt < 0 ? 0 : -peck * 0.55;
      const beat = (now - echoAt) / beatS;
      pointer.setEnabled(logic.echo && beat < R.phraseBeats && notes.length > 0 && !this.over);
      pointer.position.set(BOARD.left + beat * BOARD.beat, BOARD.y, BOARD.z - 0.2);
    }
    for (const [index, who] of logic.drummers.entries()) {
      this.syncOne(who, this.spot(index, logic.drummers.length), now, dt);
    }
  }

  private syncOne(who: Drummer, x: number, now: number, dt: number): void {
    const figure = this.figures.get(who.slot);
    const beat = who.knockAt < 0 ? 0 : Math.max(0, 1 - (now - who.knockAt) / 0.18);
    figure?.place(x, -0.45, Math.PI, beat * 0.16);
    figure?.show({ stunned: now < who.blockedUntil, moving: false }, dt, this.over);
    const drum = this.drums.get(who.slot);
    drum?.scaling.set(1 + beat * 0.08, 1 - beat * (who.knock === 'b' ? 0.22 : 0.14), 1);
  }
}

export const spechtTrommel: Sdk.MinigameModule = {
  info: INFO,
  create: () => new SpechtTrommel(),
};
