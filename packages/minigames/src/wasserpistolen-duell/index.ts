/**
 * Wasserpistolen-Duell (MG-042) – Ansicht: Vier Schützen vor einer Tafel, auf der die Wörter
 * erscheinen. Neben jeder Figur steht ein Glasrohr, das sich beim Pumpen füllt; bei „LOS“ zielt der
 * Strahl auf die eigene Ente.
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
import { DuellBot } from './bot.ts';
import { WASSERPISTOLEN_DUELL_INFO as INFO } from './info.ts';
import { DuellLogic, type DuellEvent, type Shooter, type Word } from './logic.ts';

const YARD = arenaLayout({ form: 'eckig', halfX: 6.4, halfZ: 3.2 });
const LANE = 3.1;
const FRONT = -1.5;
const BACK = 2;
const TUBE = 1.7;
const WATER = '#3fa9f5';
const DARK = '#2a2f45';
const MATT = { finish: 'matt', detail: 16 } as const;
const LACK = { finish: 'lack', detail: 16 } as const;

const BOARD: readonly PropPart[] = [
  ['box', [7.6, 2.3, 0.2], '#8a5a3c', [0, 3.5, 3.5], MATT],
  ['box', [7.1, 1.85, 0.12], '#fff8e6', [0, 3.5, 3.38], MATT],
  ['box', [0.3, 2.8, 0.3], '#8a5a3c', [-3.2, 1.2, 3.6], MATT],
  ['box', [0.3, 2.8, 0.3], '#8a5a3c', [3.2, 1.2, 3.6], MATT],
];
/** Balken je Buchstabe: x, y, Breite, Höhe (Feld 0,8 × 1,2, Mitte 0/0). */
const LETTERS: Record<string, readonly (readonly [number, number, number, number])[]> = {
  L: [
    [-0.31, 0, 0.2, 1.2],
    [0, -0.5, 0.8, 0.2],
  ],
  O: [
    [-0.31, 0, 0.2, 1.2],
    [0.31, 0, 0.2, 1.2],
    [0, 0.5, 0.6, 0.2],
    [0, -0.5, 0.6, 0.2],
  ],
  S: [
    [0, 0.5, 0.8, 0.2],
    [-0.31, 0.25, 0.2, 0.5],
    [0, 0, 0.8, 0.2],
    [0.31, -0.25, 0.2, 0.5],
    [0, -0.5, 0.8, 0.2],
  ],
  A: [
    [-0.31, 0, 0.2, 1.2],
    [0.31, 0, 0.2, 1.2],
    [0, 0.5, 0.6, 0.2],
    [0, -0.05, 0.6, 0.2],
  ],
};
const word = (text: readonly string[]): readonly PropPart[] =>
  text.flatMap((letter, index) => {
    const middle = (index - (text.length - 1) / 2) * 1.15;
    return (LETTERS[letter] ?? []).map(([x, y, width, height]): PropPart => {
      return ['box', [width, height, 0.14], DARK, [middle + x, y, 0], LACK];
    });
  });
const WORDS = {
  los: ['L', 'O', 'S'],
  lasso: ['L', 'A', 'S', 'S', 'O'],
  solo: ['S', 'O', 'L', 'O'],
  sos: ['S', 'O', 'S'],
} as const;

const GUN: readonly PropPart[] = [
  ['box', [0.24, 0.26, 0.75], SLOT_COLOR, [0, 0, 0.2], LACK],
  ['box', [0.18, 0.36, 0.2], DARK, [0, -0.24, 0], LACK],
  ['ball', [0.34], WATER, [0, 0.26, 0.05], LACK],
];
const GLASS: readonly PropPart[] = [
  ['cyl', [0.62, 0.7, 0.16], DARK, [0, 0.08, 0], LACK],
  ['cyl', [0.44, 0.44, TUBE], '#dff4ff', [0, TUBE / 2 + 0.16, 0], { ...LACK, alpha: 0.35 }],
  ['ring', [0.52, 0.09], SLOT_COLOR, [0, TUBE + 0.16, 0], LACK],
];
const FILL: readonly PropPart[] = [
  ['cyl', [0.36, 0.36, 1], WATER, [0, 0.5, 0], { ...LACK, emissive: 0.3 }],
];
/** Strahl der Länge 1 entlang +Z. */
const JET: readonly PropPart[] = [
  ['box', [0.22, 0.22, 1], '#8fd8ff', [0, 0, 0.5], { ...LACK, emissive: 0.4 }],
];
const DUCK: readonly PropPart[] = [
  ['cyl', [1, 1, 0.12], SLOT_COLOR, [0, 0.06, 0], { ...LACK, detail: 24 }],
  ['ball', [0.8, 0.62, 0.95], '#ffd43b', [0, 0.45, 0], LACK],
  ['ball', [0.52], '#ffd43b', [0, 0.92, -0.2], LACK],
  ['cyl', [0.04, 0.2, 0.26], '#ff8a1f', [0, 0.9, -0.52], { ...LACK, rot: [-Math.PI / 2, 0, 0] }],
];

type Station = Record<'gun' | 'fill' | 'jet' | 'duck', TransformNode> & { readonly x: number };

class WasserpistolenDuell extends KitMinigame<DuellLogic, DuellEvent> {
  private readonly words = new Map<Word, TransformNode>();
  private readonly stations = new Map<Slot, Station>();

  constructor() {
    super(INFO, 'duell', DuellLogic, DuellBot);
  }

  protected async build(stage: MinigameStage, _logic: DuellLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', YARD, {
      position: { x: 0, y: 6.6, z: -13.4 },
      target: { x: 0, y: 1.7, z: 0.6 },
    });
    await buildArena(stage, YARD, { ort: 'garten', kulisse: true });
    buildParts(stage, stage.node('tafel'), BOARD, 'tafel', 0);
    for (const [kind, text] of Object.entries(WORDS) as [Word, readonly string[]][]) {
      await stage.pace();
      const at = { y: 3.5, z: 3.25, hidden: true };
      this.words.set(kind, buildProp(stage, 'wort', word(text), kind, at));
    }
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const x = (index - (ctx.players.length - 1) / 2) * LANE;
      await stage.pace();
      buildProp(stage, 'druckglas', GLASS, slot, { x: x + 0.95, z: FRONT, slotColor });
      this.stations.set(slot, {
        x,
        gun: buildProp(stage, 'wasserpistole', GUN, slot, { slotColor }),
        fill: buildProp(stage, 'druck', FILL, slot, { x: x + 0.95, y: 0.17, z: FRONT }),
        jet: buildProp(stage, 'wasserstrahl', JET, slot, { hidden: true }),
        duck: buildProp(stage, 'ente', DUCK, slot, { x, z: BACK, slotColor }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: DuellLogic): DuellEvent | null {
    if (input.type === 'press' && input.button === 'a') return logic.pump(slot);
    return input.type === 'release' && input.button === 'a' ? logic.release(slot) : null;
  }

  protected override status(slot: Slot, logic: DuellLogic) {
    const shooter = logic.shooter(slot);
    if (!shooter) return undefined;
    if (logic.clock.time < shooter.wetUntil) return 'pitschnass';
    if (shooter.shot?.round === logic.round) return `+${String(shooter.shot.litres)}`;
    if (shooter.pumpAt === null) return undefined;
    return `Druck ${String(Math.round(logic.pressure(shooter) * 100))} %`;
  }

  protected override banner(logic: DuellLogic) {
    const { sign } = logic;
    return sign ? `${WORDS[sign.kind].join('')}!` : undefined;
  }

  protected onEvent(event: DuellEvent, fx: Sdk.MinigameFx): void {
    if (event.type === 'word') {
      // Alle Wörter klingen gleich: Lesen, nicht hören.
      fx.sound('tick', { volume: 0.6 });
      return;
    }
    const x = this.stations.get(event.slot)?.x ?? 0;
    switch (event.type) {
      case 'shot': {
        fx.sound('splash', { volume: 0.3 + event.litres * 0.05, pitch: 1.4 - event.litres * 0.05 });
        fx.burst('splash', { x, y: 0.9, z: BACK }, '#8fd8ff');
        return;
      }
      case 'wet': {
        fx.sound('buzz', { volume: 0.5 });
        fx.burst('splash', { x, y: 1.4, z: FRONT }, '#8fd8ff');
        return;
      }
      case 'best': {
        fx.sound('coin');
        fx.burst('stars', { x, y: 1.4, z: BACK });
      }
    }
  }

  protected sync(dt: number, logic: DuellLogic): void {
    const { sign } = logic;
    for (const [kind, node] of this.words) node.setEnabled(kind === sign?.kind && !this.over);
    for (const shooter of logic.shooters) this.syncShooter(shooter, logic, dt);
  }

  private syncShooter(shooter: Shooter, logic: DuellLogic, dt: number): void {
    const now = logic.clock.time;
    const station = this.stations.get(shooter.slot);
    if (!station) return;
    const { x, gun, fill, jet, duck } = station;
    const pressure = logic.pressure(shooter);
    fill.setEnabled(pressure > 0.01);
    fill.scaling.y = Math.max(0.01, pressure * (TUBE - 0.06));
    const { shot } = shooter;
    const since = shot ? now - shot.at : 9;
    const power = since < 0.4 ? (shot?.litres ?? 0) / 10 : 0;
    // Wer pumpt, zittert mit dem Druck mit.
    const shake = pressure > 0 ? Math.sin(now * 38) * 0.02 * pressure : 0;
    gun.position.set(x + 0.32 + shake, 1 + power * 0.1, FRONT + 0.5);
    gun.rotation.x = power * -0.25;
    jet.setEnabled(power > 0 && !this.over);
    jet.position.set(x + 0.32, 1.02, FRONT + 1.05);
    jet.rotation.y = -0.12;
    jet.scaling.set(0.4 + power, 0.4 + power, Math.min(1, since / 0.08) * (BACK - FRONT - 1.2));
    duck.rotation.x = since < 0.7 ? Math.sin(since * 20) * 0.35 * (0.7 - since) : 0;
    const wet = now < shooter.wetUntil;
    const figure = this.figures.get(shooter.slot);
    figure?.place(x, FRONT, 0.12);
    figure?.show({ stunned: wet, dashing: power > 0, moving: false }, dt, this.over);
  }
}

export const wasserpistolenDuell: Sdk.MinigameModule = {
  info: INFO,
  create: () => new WasserpistolenDuell(),
};
