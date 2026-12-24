/**
 * Eulen-Starren (MG-048) – Ansicht: ein dicker Ast bei Nacht, darauf die Figuren mit riesigen
 * Eulenaugen. In der Mitte senkt sich ein Licht herab: Nur die Glühbirne zählt, Diskokugel,
 * Laterne und Mond sind Ablenkung. Die Lampen über jeder Figur zeigen die Starrstufe.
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
import { EulenBot } from './bot.ts';
import { EULEN_STARREN_INFO as INFO } from './info.ts';
import { EULEN_RULES as R, EulenLogic, type EulenEvent, type Lamp, type Starer } from './logic.ts';

const NEST = arenaLayout({ form: 'eckig', halfX: 6, halfZ: 2 });
const LANE = 3;
/** Oberkante des Asts, Augenhöhe darüber, Platz des Lichts. */
const BRANCH = 0.9;
const EYES = BRANCH + 1.25;
const LIGHT = { y: 5.6, z: 0.4 } as const;
const BARK = '#6b4a30';
const GLOW = '#fff1a8';
const MATT = { finish: 'matt', detail: 18 } as const;
const LACK = { finish: 'lack', detail: 18 } as const;

const SCENE: readonly PropPart[] = [
  // Nachthimmel als Tafel hinter dem Ast.
  ['box', [17, 9.5, 0.2], '#27305c', [0, 4.2, 3.2], MATT],
  ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((n): PropPart => {
    const at = [((n * 3.7) % 15) - 7.3, 4 + ((n * 2.3) % 4.4), 3.05];
    return ['ball', [0.12 + (n % 3) * 0.05], '#fff6c8', at, { emissive: 0.9, detail: 8 }];
  }),
  ['cyl', [0.8, 1, 13], BARK, [0, BRANCH - 0.45, 0], { ...MATT, rot: [0, 0, Math.PI / 2] }],
  ...[-6, -3, 0, 3, 6].map((x, n): PropPart => {
    return ['ball', [1.3, 0.8, 0.9], '#3f7a45', [x, 0.45 - (n % 2) * 0.1, -0.35], MATT];
  }),
];
const EYE_PARTS: readonly PropPart[] = [-0.36, 0.36].flatMap((x): PropPart[] => [
  ['ball', [0.78], '#ffffff', [x, 0, 0], LACK],
  ['ball', [0.5, 0.5, 0.24], '#ffb01f', [x, 0, -0.3], LACK],
  ['ball', [0.26, 0.26, 0.16], '#1d1410', [x, 0, -0.39], LACK],
]);
const LIDS: readonly PropPart[] = [-0.36, 0.36].flatMap((x): PropPart[] => [
  ['ball', [0.82, 0.78, 0.8], SLOT_COLOR, [x, 0, 0], LACK],
  ['box', [0.6, 0.07, 0.1], '#1d1410', [x, -0.08, -0.4], LACK],
]);
const TEARS: readonly PropPart[] = [-0.42, 0.42].flatMap((x): PropPart[] => [
  ['ball', [0.2, 0.32, 0.2], '#6fc8ff', [x, -0.5, -0.36], LACK],
  ['ball', [0.15, 0.24, 0.15], '#6fc8ff', [x * 1.15, -0.85, -0.34], LACK],
]);
/** Ein Lämpchen je Starrstufe. */
const PIP: readonly PropPart[] = [['ball', [0.24], GLOW, [], { emissive: 0.8, detail: 10 }]];
const CORD: PropPart = ['cyl', [0.05, 0.05, 2.4], '#1d1410', [0, 1.8, 0], MATT];
const LAMPS: Record<Lamp, readonly PropPart[]> = {
  birne: [
    CORD,
    ['cyl', [0.42, 0.42, 0.5], '#8a93a6', [0, 0.62, 0], { finish: 'metall', detail: 14 }],
    ['ball', [1.05, 1.15, 1.05], '#ffe98a', [0, 0, 0], { ...LACK, emissive: 0.5 }],
    ['cyl', [0.28, 0.5, 0.3], '#ffe98a', [0, 0.45, 0], { ...LACK, emissive: 0.5 }],
  ],
  disco: [
    CORD,
    ['ball', [1.2], '#b9c3d6', [0, 0, 0], { finish: 'metall', detail: 6 }],
    ...[0, 1, 2, 3, 4].map((n): PropPart => {
      const color = ['#ff4f8b', '#4fd1ff', '#8bff6f', '#ffd43b', '#c07bff'][n] ?? '#ffffff';
      const at = [Math.cos(n * 1.3) * 0.42, Math.sin(n * 1.3) * 0.42, -0.45];
      return ['box', [0.22], color, at, { ...LACK, emissive: 0.7 }];
    }),
  ],
  laterne: [
    CORD,
    ['cyl', [0.2, 1, 0.35], '#e0554a', [0, 0.6, 0], { ...LACK, detail: 4 }],
    ['box', [0.7, 0.85, 0.7], '#ffd98a', [0, 0, 0], { ...LACK, emissive: 0.5 }],
    ['box', [0.86, 0.12, 0.86], '#e0554a', [0, -0.48, 0], LACK],
    ['box', [0.08, 0.9, 0.74], '#e0554a', [0, 0, 0], LACK],
  ],
  mond: [
    CORD,
    ['ball', [1.3, 1.3, 0.4], '#fff1c0', [0, 0, 0], { ...LACK, emissive: 0.5 }],
    // Dunkler Ausschnitt macht aus der Scheibe eine Sichel.
    ['ball', [1.05, 1.05, 0.5], '#27305c', [0.36, 0.14, -0.06], MATT],
  ],
};
const HALO: readonly PropPart[] = [
  ['ball', [2.2, 2.2, 0.1], GLOW, [], { alpha: 0.4, emissive: 1, detail: 24 }],
];

type Face = Record<'eyes' | 'lids' | 'tears', TransformNode> & { pips: TransformNode[]; x: number };

class EulenStarren extends KitMinigame<EulenLogic, EulenEvent> {
  private readonly lamps = new Map<Lamp, TransformNode>();
  private readonly faces = new Map<Slot, Face>();
  private halo: TransformNode | null = null;
  /** Letzter Blitz (nur Bild). */
  private flash: { lamp: Lamp; at: number } | null = null;

  constructor() {
    super(INFO, 'eulen', EulenLogic, EulenBot);
  }

  protected async build(stage: MinigameStage, _logic: EulenLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'seite', NEST, { zoom: 0.8, targetY: 3 });
    await buildArena(stage, NEST, { ort: 'wald', kulisse: true });
    buildParts(stage, stage.node('nacht'), SCENE, 'nacht', 0);
    for (const [kind, parts] of Object.entries(LAMPS) as [Lamp, readonly PropPart[]][]) {
      await stage.pace();
      this.lamps.set(kind, buildProp(stage, 'licht', parts, kind, { ...LIGHT, hidden: true }));
    }
    this.halo = buildProp(stage, 'lichtschein', HALO, 0, { ...LIGHT, z: 1.4, hidden: true });
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const x = (index - (ctx.players.length - 1) / 2) * LANE;
      await stage.pace();
      const at = { x, y: EYES, z: -0.55 };
      this.faces.set(slot, {
        x,
        eyes: buildProp(stage, 'eulenaugen', EYE_PARTS, slot, at),
        lids: buildProp(stage, 'augenlider', LIDS, slot, { ...at, slotColor, hidden: true }),
        tears: buildProp(stage, 'traenen', TEARS, slot, { ...at, hidden: true }),
        pips: R.worth.map((_, n) => {
          const spot = { x: x + (n - 2) * 0.34, y: BRANCH - 0.45, z: -1, hidden: true };
          return buildProp(stage, 'starrstufe', PIP, `${String(slot)}-${String(n)}`, spot);
        }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player, { badgeHeight: 2.35 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: EulenLogic): EulenEvent | null {
    return input.type === 'press' && input.button === 'a' ? logic.blink(slot) : null;
  }

  protected override status(slot: Slot, logic: EulenLogic) {
    const starer = logic.starer(slot);
    if (!starer) return undefined;
    if (logic.clock.time - starer.gainedAt < 0.9) return `+${String(starer.gained)}`;
    if (!logic.isOpen(starer)) return starer.crying ? 'Tränen!' : 'blinzelt';
    return `starrt für ${String(R.worth[logic.level(starer)] ?? 1)}`;
  }

  protected onEvent(event: EulenEvent, fx: Sdk.MinigameFx, logic: EulenLogic): void {
    switch (event.type) {
      case 'glow': {
        // Alle Lichter klingen gleich: hinschauen!
        fx.sound('tick', { volume: 0.4, pitch: 0.8 });
        return;
      }
      case 'flash': {
        this.flash = { lamp: event.lamp, at: logic.clock.time };
        const real = event.lamp === 'birne';
        fx.sound(real ? 'go' : 'whoosh', { volume: real ? 0.7 : 0.3 });
        if (real) fx.burst('stars', { x: 0, ...LIGHT });
        return;
      }
      case 'seen': {
        if (event.top) fx.sound('coin');
        fx.burst(event.top ? 'confetti' : 'sparkle', this.eyesOf(event.slot));
        return;
      }
      case 'blink': {
        fx.sound('tick', { volume: 0.2, pitch: 1.6 });
        return;
      }
      case 'tears': {
        fx.sound('fall', { volume: 0.4 });
        fx.burst('splash', this.eyesOf(event.slot), '#6fc8ff');
      }
    }
  }

  private eyesOf(slot: Slot) {
    return { x: this.faces.get(slot)?.x ?? 0, y: EYES, z: -1 };
  }

  protected sync(dt: number, logic: EulenLogic): void {
    const now = logic.clock.time;
    const { glowing } = logic;
    const after = this.flash && now - this.flash.at < 0.3 ? this.flash : null;
    const lit = after?.lamp ?? glowing?.kind;
    const share = after ? 1 : glowing ? (now - glowing.at) / R.glowS : 0;
    // Das Licht gleitet zu Beginn herab, damit man es kommen sieht.
    const drop = glowing && !after ? Math.max(0, 1 - (now - glowing.at) / 0.2) * 1.4 : 0;
    for (const [kind, node] of this.lamps) {
      node.setEnabled(kind === lit && !this.over);
      node.position.y = LIGHT.y + drop;
      node.rotation.y = kind === 'disco' ? now * 1.2 : 0;
    }
    this.halo?.setEnabled(lit !== undefined && !this.over);
    this.halo?.position.set(0, LIGHT.y + drop, LIGHT.z + 1);
    this.halo?.scaling.setAll(after ? 2.6 : 0.4 + share * 0.9);
    for (const starer of logic.starers) this.syncStarer(starer, logic, dt);
  }

  private syncStarer(starer: Starer, logic: EulenLogic, dt: number): void {
    const now = logic.clock.time;
    const face = this.faces.get(starer.slot);
    if (!face) return;
    const open = logic.isOpen(starer);
    const dry = open ? logic.dryness(starer) : 0;
    const level = open ? logic.level(starer) : -1;
    // Je trockener, desto größer; ab der vorletzten Stufe zittern die Augen.
    const shiver = dry > 0.6 ? Math.sin(now * 55) * 0.05 * dry : 0;
    face.eyes.setEnabled(open);
    face.eyes.position.x = face.x + shiver;
    face.eyes.scaling.setAll(0.78 + dry * 0.42);
    face.lids.setEnabled(!open);
    face.lids.scaling.setAll(0.8);
    face.tears.setEnabled(!open && starer.crying);
    for (const [n, pip] of face.pips.entries()) pip.setEnabled(n <= level && !this.over);
    const figure = this.figures.get(starer.slot);
    figure?.place(face.x, 0, Math.PI, BRANCH);
    figure?.show({ stunned: !open && starer.crying, moving: false }, dt, this.over);
  }
}

export const eulenStarren: Sdk.MinigameModule = {
  info: INFO,
  create: () => new EulenStarren(),
};
