/**
 * Schnecken-Post (MG-152) – Ansicht: Postplatz im Garten, die Kamera folgt den Läuferinnen. Kästen
 * und Briefe tragen denselben Stempel (Farbe und Form), Schnecken haben ein Haus im Muster des
 * Stempels und Fühler. Logik in `logic.ts`.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, isMoving } from '@chaos-party/minigame-kit';
import {
  GoodsPools,
  KitMinigame,
  SLOT_COLOR,
  SlotFigure,
  buildArena,
  buildProp,
  createCamera,
  type KitCamera,
  type MinigameStage,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { PostBot } from './bot.ts';
import { SCHNECKEN_POST_INFO as INFO } from './info.ts';
import { BOXES, POST_RULES as R, PostLogic, type PostEvent } from './logic.ts';

const YARD = arenaLayout({ form: 'rund', radius: R.radius + 0.3 });
const LACK = { finish: 'lack', detail: 14 } as const;
const MATT = { finish: 'matt', detail: 12 } as const;
const UP = Math.PI / 2;

/**
 * Vier Stempel: Blume, Mond, Kreuz, Tropfen. Eigene Farben und Formen, die keinem Platz gehören.
 * Liegend (von oben zu sehen), etwa 1 m groß.
 */
const COLORS = ['#f06595', '#7048e8', '#0ca678', '#f08c00'] as const;
const STAMPS: readonly (readonly PropPart[])[] = [
  [0, 1, 2, 3, 4].map((n): PropPart => {
    const a = (n / 5) * Math.PI * 2;
    return [
      'ball',
      [0.42, 0.12, 0.42],
      COLORS[0],
      [Math.cos(a) * 0.26, 0, Math.sin(a) * 0.26],
      LACK,
    ];
  }),
  [
    ['cyl', [0.36, 0.36, 0.1], COLORS[1], [0.18, 0, 0.2], LACK],
    ['cyl', [0.36, 0.36, 0.1], COLORS[1], [-0.04, 0, 0.3], LACK],
    ['cyl', [0.36, 0.36, 0.1], COLORS[1], [-0.22, 0, 0.08], LACK],
    ['cyl', [0.36, 0.36, 0.1], COLORS[1], [-0.18, 0, -0.18], LACK],
    ['cyl', [0.36, 0.36, 0.1], COLORS[1], [0.08, 0, -0.28], LACK],
  ],
  [
    ['box', [0.84, 0.1, 0.28], COLORS[2], [0, 0, 0], LACK],
    ['box', [0.28, 0.1, 0.84], COLORS[2], [0, 0, 0], LACK],
  ],
  [
    ['cyl', [0.62, 0.62, 0.1], COLORS[3], [0, 0, -0.14], LACK],
    ['cyl', [0.6, 0.6, 0.1], COLORS[3], [0, 0, 0.16], { ...LACK, detail: 3, rot: [0, -UP] }],
  ],
];
const lifted = (parts: readonly PropPart[], y: number, by: number): PropPart[] =>
  parts.map(([shape, size, color, at = [], options]) => [
    shape,
    size.map((value) => value * by),
    color,
    [(at[0] ?? 0) * by, (at[1] ?? 0) * by + y, (at[2] ?? 0) * by],
    options ?? {},
  ]);
const LETTERS = STAMPS.map((stamp): readonly PropPart[] => [
  ['box', [1.05, 0.1, 0.78], '#fffdf5', [0, 0.05, 0], { ...MATT, emissive: 0.15 }],
  ...lifted(stamp, 0.12, 0.72),
]);
/** Schnecken: Haus oben mit dem Stempel, Kopf nach +z, Fühler. */
const SNAILS = STAMPS.map((stamp, n): readonly PropPart[] => [
  ['ball', [0.5, 0.3, 1.5], '#ffd8a8', [0, 0.15, 0.1], MATT],
  ['ball', [1, 0.8, 1], COLORS[n] ?? COLORS[0], [0, 0.5, -0.1], LACK],
  ['cyl', [0.72, 0.8, 0.12], '#fffdf5', [0, 0.9, -0.1], MATT],
  ...lifted(stamp, 0.98, 0.66),
  ['cyl', [0.06, 0.06, 0.45], '#8a5a3c', [-0.13, 0.45, 0.72], { ...MATT, rot: [0.4] }],
  ['cyl', [0.06, 0.06, 0.45], '#8a5a3c', [0.13, 0.45, 0.72], { ...MATT, rot: [0.4] }],
]);
const box = (stamp: number): readonly PropPart[] => [
  ['box', [0.24, 0.9, 0.24], '#8a5a3c', [0, 0.45, 0], MATT],
  ['box', [1.5, 1, 0.9], COLORS[stamp] ?? COLORS[0], [0, 1.3, 0], LACK],
  ['cyl', [0.9, 0.9, 1.5], COLORS[stamp] ?? COLORS[0], [0, 1.8, 0], { ...LACK, rot: [0, 0, UP] }],
  ['box', [1, 0.14, 0.1], '#22222a', [0, 1.62, -0.44], MATT],
  ['cyl', [2.5, 2.5, 0.05], '#fffdf5', [0, 0.04, 0], { ...MATT, detail: 28 }],
];
const PLATE: readonly PropPart[] = [
  ['cyl', [1.5, 1.5, 0.12], '#fffdf5', [0, 0, 0], { ...MATT, detail: 24, emissive: 0.25 }],
];
const TRAY: readonly PropPart[] = [['box', [1, 0.08, 0.8], SLOT_COLOR, [0, 0, 0], LACK]];

class SchneckenPost extends KitMinigame<PostLogic, PostEvent> {
  private camera: KitCamera | null = null;
  private letters: GoodsPools | null = null;
  private snails: GoodsPools | null = null;
  private readonly trays = new Map<Slot, TransformNode>();

  constructor() {
    super(INFO, 'post', PostLogic, PostBot);
  }

  protected async build(stage: MinigameStage, _logic: PostLogic, ctx: Sdk.MinigameContext) {
    this.camera = createCamera(stage, 'verfolger', YARD, { zoom: 1.35, targetY: 0.4 });
    this.camera.camera.beta = 0.74;
    await buildArena(stage, YARD, { ort: 'garten', kulisse: true });
    for (const { stamp, x, z } of BOXES) {
      await stage.pace();
      buildProp(stage, 'briefkasten', box(stamp), stamp, { x, z, compact: true });
      // Der Stempel hängt als Schild zur Kamera geneigt über dem Kasten.
      const sign = buildProp(stage, 'stempelschild', PLATE, stamp, { x, y: 2.85, z });
      sign.rotation.x = -0.8;
      const big = lifted(STAMPS[stamp] ?? [], 0.1, 1.25);
      buildProp(stage, 'stempel', big, stamp, { parent: sign, compact: true });
    }
    this.letters = await GoodsPools.create(stage, 'brief', LETTERS, 5);
    this.snails = await GoodsPools.create(stage, 'briefschnecke', SNAILS, 3);
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      this.trays.set(slot, buildProp(stage, 'posttablett', TRAY, slot, { slotColor }));
      this.figures.set(slot, await SlotFigure.create(stage, player, { badgeHeight: 3.1 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: PostLogic) {
    return input.type === 'move' ? logic.steer(slot, input.x, input.y) : null;
  }

  protected override status(slot: Slot, logic: PostLogic) {
    const stack = logic.carrier(slot)?.stack ?? [];
    if (stack.some(({ mail }) => mail.snail)) return 'Schnecke! Eilig!';
    return stack.length === R.stack ? 'Stapel voll' : undefined;
  }

  protected onEvent(event: PostEvent, fx: Sdk.MinigameFx): void {
    const at = { x: event.x, y: 1.2, z: event.z };
    switch (event.type) {
      case 'pick':
        fx.sound('pop', { volume: 0.4 });
        return;
      case 'slip':
        fx.sound('fall', { volume: 0.5, pitch: 1.4 });
        fx.burst('smoke', { ...at, y: 0.4 });
        return;
      case 'post':
        fx.sound('coin', { pitch: 0.9 + event.points * 0.08 });
        fx.burst('sparkle', { ...at, y: 1.9 }, event.points > 1 ? '#ffd43b' : undefined);
        return;
      case 'won':
        fx.sound('cheer');
        fx.burst('confetti', { ...at, y: 2.4 });
    }
  }

  protected sync(dt: number, logic: PostLogic): void {
    const { letters, snails } = this;
    if (!letters || !snails) return;
    const now = logic.clock.time;
    letters.begin();
    snails.begin();
    for (const { heading, id, snail, stamp, x, z } of logic.mail) {
      if (!snail) {
        letters.put(stamp, id, { x, y: 0.04, z }, 1, ((id * 37) % 9) * 0.1 - 0.4);
        continue;
      }
      const node = snails.put(stamp, id, { x, y: 0, z }, 0.95, heading);
      if (node) node.scaling.z = 0.95 + Math.sin(now * 5 + id) * 0.09;
    }
    for (const carrier of logic.carriers) {
      const { heading, slot, stack, x, z } = carrier;
      // Der Stapel schwankt über dem Kopf mit.
      this.trays.get(slot)?.position.set(x, 2.02, z);
      this.trays.get(slot)?.setEnabled(stack.length > 0);
      let y = 2.08;
      for (const { mail, since } of stack) {
        const late = Math.max(0, (now - since) / R.slipS - 0.5) * 2;
        const wiggle = mail.snail ? Math.sin(now * 22) * 0.12 * late : 0;
        const at = { x: x + wiggle, y, z };
        (mail.snail ? snails : letters).put(mail.stamp, mail.id, at, 0.8, wiggle);
        y += mail.snail ? 0.85 : 0.14;
      }
      const figure = this.figures.get(slot);
      figure?.place(x, z, heading);
      if (figure && stack.length > 0) figure.badge.position.y = y + 0.55;
      figure?.show({ stunned: false, moving: isMoving(carrier) }, dt, this.over);
    }
    letters.end();
    snails.end();
    this.camera?.follow(logic.carriers, dt);
  }
}

export const schneckenPost: Sdk.MinigameModule = {
  info: INFO,
  create: () => new SchneckenPost(),
};
