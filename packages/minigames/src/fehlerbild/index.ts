/**
 * Fehlerbild (MG-144) – Ansicht: zwei gerahmte Bilder an der Wand, jedes schaukelt in seinem eigenen
 * Takt. Jede Lupe gibt es doppelt, sie liegt in beiden Bildern auf derselben Stelle. Beim Auflösen
 * bekommt ein Fehler nach dem anderen einen goldenen Ring.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  buildSlotPlate,
  createCamera,
  CROSSHAIR_CORNERS,
  KitMinigame,
  type MinigameStage,
  type PropPart,
  SLOT_COLOR,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { BildBot } from './bot.ts';
import { FEHLERBILD_INFO as INFO } from './info.ts';
import { BildLogic, MOTIFS, type BildEvent } from './logic.ts';

const ROOM = arenaLayout({ form: 'eckig', halfX: 8.4, halfZ: 2.6 });
const LACK = { finish: 'lack', detail: 14 } as const;
const MATT = { finish: 'matt', detail: 14 } as const;
const UP = Math.PI / 2;
const WALL = 1.7;
/** Mitten der beiden Bilder. */
const PICTURES = [-4.1, 4.1] as const;
const PICTURE_Y = 5.05;

const PANEL: readonly PropPart[] = [
  ['box', [7.7, 5.7, 0.2], '#c98b4f', [0, 0, 0.3], MATT],
  ['box', [7.2, 5.2, 0.1], '#e6f7d9', [0, 0, 0.18], MATT],
  ['box', [7.2, 1.3, 0.04], '#c3e6a5', [0, -1.95, 0.12], MATT],
];

interface Look {
  readonly body: readonly PropPart[];
  readonly extra: (color: string) => PropPart[];
  readonly colors: readonly [string, string];
}
/** Alle Dinge etwa 1,1 m groß, Mitte im Ursprung. `extra` ist das Beiwerk mit seinen zwei Farben. */
const LOOKS: Readonly<Record<(typeof MOTIFS)[number], Look>> = {
  pilz: {
    body: [['cyl', [0.26, 0.38, 0.6], '#fff3d6', [0, -0.26, 0], MATT]],
    extra: (c) => [['ball', [1, 0.66, 0.4], c, [0, 0.14, 0], LACK]],
    colors: ['#e03131', '#4dabf7'],
  },
  tanne: {
    body: [
      ['cyl', [0, 0.9, 0.6], '#2b8a3e', [0, -0.16, 0], MATT],
      ['cyl', [0, 0.66, 0.5], '#37b24d', [0, 0.18, 0], MATT],
      ['box', [0.18, 0.2, 0.18], '#6b4428', [0, -0.52, 0], MATT],
    ],
    extra: (c) => [['ball', [0.34], c, [0, 0.46, 0], LACK]],
    colors: ['#ffd43b', '#e03131'],
  },
  igel: {
    body: [
      ['ball', [0.95, 0.66, 0.4], '#6b4428', [0.05, -0.16, 0], MATT],
      ['ball', [0.36, 0.3, 0.36], '#f0c08a', [-0.42, -0.24, -0.06], MATT],
      ['ball', [0.11], '#17121f', [-0.6, -0.22, -0.14], LACK],
    ],
    extra: (c) => [['ball', [0.38], c, [0.12, 0.3, -0.05], LACK]],
    colors: ['#e03131', '#ffe066'],
  },
  blume: {
    body: [
      ['box', [0.1, 0.66, 0.08], '#2b8a3e', [0, -0.24, 0], MATT],
      ['ball', [0.34, 0.16, 0.1], '#37b24d', [0.18, -0.34, 0], MATT],
      ['ball', [0.3], '#ffd43b', [0, 0.24, -0.1], LACK],
    ],
    extra: (c) => [['ring', [0.52, 0.27], c, [0, 0.24, 0], { ...LACK, rot: [UP] }]],
    colors: ['#f06595', '#ffffff'],
  },
  vogel: {
    body: [
      ['ball', [0.8, 0.62, 0.4], '#4dabf7', [0, 0, 0], LACK],
      ['cyl', [0, 0.2, 0.3], '#ff922b', [-0.5, 0.04, 0], { ...LACK, rot: [0, 0, UP] }],
      ['ball', [0.12], '#17121f', [-0.22, 0.12, -0.2], LACK],
    ],
    extra: (c) => [['ball', [0.5, 0.34, 0.16], c, [0.16, -0.02, -0.22], LACK]],
    colors: ['#1c3faa', '#ffe066'],
  },
  falter: {
    body: [['ball', [0.16, 0.8, 0.2], '#3b2413', [0, 0, -0.06], MATT]],
    extra: (c) => [
      ['ball', [0.5, 0.62, 0.1], c, [-0.3, 0.12, 0], LACK],
      ['ball', [0.5, 0.62, 0.1], c, [0.3, 0.12, 0], LACK],
    ],
    colors: ['#ff922b', '#9775fa'],
  },
  eule: {
    body: [
      ['ball', [0.74, 0.98, 0.4], '#8a5a3c', [0, 0, 0], MATT],
      ['ball', [0.3, 0.3, 0.12], '#ffffff', [-0.17, 0.2, -0.2], LACK],
      ['ball', [0.3, 0.3, 0.12], '#ffffff', [0.17, 0.2, -0.2], LACK],
      ['ball', [0.12], '#17121f', [-0.15, 0.2, -0.27], LACK],
      ['ball', [0.12], '#17121f', [0.15, 0.2, -0.27], LACK],
    ],
    extra: (c) => [['ball', [0.5, 0.42, 0.12], c, [0, -0.2, -0.18], MATT]],
    colors: ['#ffe8cc', '#e03131'],
  },
  schnecke: {
    body: [
      ['ball', [1, 0.24, 0.3], '#d9b38c', [0, -0.32, 0], MATT],
      ['ball', [0.24, 0.5, 0.24], '#d9b38c', [-0.42, -0.12, 0], MATT],
    ],
    extra: (c) => [['ball', [0.66, 0.66, 0.34], c, [0.12, -0.02, 0], LACK]],
    colors: ['#f76707', '#1c7ed6'],
  },
  ballon: {
    body: [
      ['box', [0.04, 0.4, 0.04], '#6b4428', [0, -0.22, 0], MATT],
      ['box', [0.3, 0.22, 0.24], '#a8703c', [0, -0.46, 0], MATT],
    ],
    extra: (c) => [['ball', [0.7, 0.78, 0.4], c, [0, 0.2, 0], LACK]],
    colors: ['#e03131', '#ffd43b'],
  },
  haus: {
    body: [
      ['box', [0.76, 0.56, 0.24], '#ffffff', [0, -0.24, 0], MATT],
      ['box', [0.2, 0.34, 0.06], '#6b4428', [0, -0.35, -0.14], MATT],
    ],
    extra: (c) => [
      ['cyl', [0, 1.1, 0.5], c, [0, 0.28, 0], { finish: 'matt', detail: 4, rot: [0, Math.PI / 4] }],
    ],
    colors: ['#c92a2a', '#364fc7'],
  },
  fisch: {
    body: [
      ['ball', [0.8, 0.5, 0.3], '#ff922b', [-0.06, 0, 0], LACK],
      ['ball', [0.12], '#17121f', [-0.3, 0.06, -0.14], LACK],
    ],
    extra: (c) => [['cyl', [0.5, 0, 0.36], c, [0.46, 0, 0], { ...LACK, rot: [0, 0, -UP] }]],
    colors: ['#1c7ed6', '#fff3bf'],
  },
  mond: {
    body: [
      ['ball', [0.9, 0.9, 0.3], '#ffe066', [0, -0.08, 0], LACK],
      ['ball', [0.12], '#5c3a1e', [-0.16, 0, -0.15], LACK],
      ['ball', [0.12], '#5c3a1e', [0.16, 0, -0.15], LACK],
    ],
    extra: (c) => [['cyl', [0, 0.62, 0.46], c, [0.06, 0.46, 0], { ...LACK, rot: [0, 0, -0.25] }]],
    colors: ['#4263eb', '#ffffff'],
  },
};
const FOUND: readonly PropPart[] = [
  ['ring', [1.5, 0.16], '#2b2426', [0, 0, 0.03], { detail: 26, rot: [UP] }],
  ['ring', [1.5, 0.12], '#ffd43b', [0, 0, -0.04], { detail: 26, rot: [UP], emissive: 0.7 }],
];

/** Ein Ding in einem Bild: Körper, Beiwerk und (nur rechts) Beiwerk in der anderen Farbe. */
interface Motif {
  readonly body: TransformNode;
  readonly extra: TransformNode;
  readonly other: TransformNode | null;
}

class Fehlerbild extends KitMinigame<BildLogic, BildEvent> {
  private readonly panels: TransformNode[] = [];
  private readonly motifs: Motif[][] = [[], []];
  private readonly lenses = new Map<Slot, TransformNode[]>();
  private readonly finds: TransformNode[][] = [[], []];

  constructor() {
    super(INFO, 'bild', BildLogic, BildBot);
  }

  protected async build(stage: MinigameStage, _logic: BildLogic, ctx: Sdk.MinigameContext) {
    // Links oben liegt die Punkteliste, darum rückt alles etwas nach rechts.
    createCamera(stage, 'fest', ROOM, {
      position: { x: -3, y: 5.6, z: -17.5 },
      target: { x: -3, y: 4.3, z: 0 },
    });
    await buildArena(stage, ROOM, { ort: 'wald', kulisse: true });
    for (const [side, x] of PICTURES.entries()) {
      const panel = buildProp(stage, 'bild', PANEL, side, { x, y: PICTURE_Y, z: WALL });
      this.panels.push(panel);
      for (const [n, id] of MOTIFS.entries()) {
        await stage.pace();
        const { body, colors, extra } = LOOKS[id];
        const key = `${String(side)}-${String(n)}`;
        const root = buildProp(stage, 'bildding', body, key, { parent: panel, hidden: true });
        this.motifs[side]?.push({
          body: root,
          extra: buildProp(stage, 'beiwerk', extra(colors[0]), key, { parent: root }),
          other:
            side === 0
              ? null
              : buildProp(stage, 'beiwerk', extra(colors[1]), `${key}-neu`, { parent: root }),
        });
      }
      for (let n = 0; n < 4; n++) {
        const key = `${String(side)}-${String(n)}`;
        this.finds[side]?.push(
          buildProp(stage, 'fund', FOUND, key, { parent: panel, hidden: true }),
        );
      }
    }
    for (const player of ctx.players) {
      await stage.pace();
      this.lenses.set(
        player.slot,
        this.panels.map((panel, side) => buildLens(stage, player, panel, side)),
      );
      this.figures.set(player.slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: BildLogic): BildEvent | null {
    if (input.type !== 'press') return null;
    return input.button === 'a' ? logic.next(slot) : logic.stamp(slot);
  }

  protected override status(slot: Slot, logic: BildLogic) {
    const seeker = logic.seeker(slot);
    if (!seeker) return undefined;
    if (logic.rounds.phase === 'loesen') {
      return seeker.gain === 0
        ? undefined
        : `${seeker.gain > 0 ? '+' : '−'}${String(Math.abs(seeker.gain))}`;
    }
    if (logic.rounds.phase !== 'fragen') return undefined;
    return seeker.stamps > 0 ? `noch ${String(seeker.stamps)} Stempel` : 'fertig ✓';
  }

  protected override banner({ changes, factor, rounds, shown }: BildLogic) {
    if (rounds.phase === 'loesen') return `Fehler ${String(shown.length)} von ${String(changes)}`;
    if (rounds.phase === 'warten') return undefined;
    const many = `${String(changes)} Fehler`;
    return factor > 1 ? `${many}, zählt ${String(factor)}-fach!` : `Finde ${many}!`;
  }

  protected onEvent(event: BildEvent, fx: Sdk.MinigameFx, logic: BildLogic): void {
    switch (event.type) {
      case 'next':
        fx.sound('tick', { volume: 0.12, pitch: 1.3 });
        return;
      case 'stamp':
        fx.sound('bump', { volume: 0.4 });
        return;
      case 'phase':
        if (event.phase === 'zeigen') fx.sound('whoosh', { volume: 0.5 });
        if (event.phase === 'loesen') fx.sound('buzz', { volume: 0.3 });
        return;
      case 'found': {
        const item = logic.items[event.item];
        fx.sound('coin', { pitch: 0.9 + logic.shown.length * 0.1 });
        fx.burst('sparkle', {
          x: PICTURES[1] + (item?.x ?? 0),
          y: PICTURE_Y + (item?.y ?? 0),
          z: 1,
        });
        return;
      }
      case 'result': {
        const figure = this.figures.get(event.seeker.slot);
        if (event.seeker.gain <= 0 || !figure) return;
        const { x, z } = figure.root.position;
        fx.burst('confetti', { x, y: 1.8, z }, figure.player.color);
      }
    }
  }

  protected sync(dt: number, logic: BildLogic): void {
    const now = logic.clock.time;
    const { phase } = logic.rounds;
    for (const [side, panel] of this.panels.entries()) {
      // Zwei verschiedene Takte, damit man die Bilder nicht einfach übereinanderlegt.
      const pace = side === 0 ? 1.1 : 1.45;
      panel.position.x = (PICTURES[side] ?? 0) + Math.sin(now * pace) * 0.12;
      panel.position.y = PICTURE_Y + Math.cos(now * pace * 0.8) * 0.1;
      panel.rotation.z = Math.sin(now * pace * 0.7 + side) * 0.035;
      for (const [n, motif] of (this.motifs[side] ?? []).entries()) {
        const item = logic.items.find((entry) => entry.motif === n);
        motif.body.setEnabled(item !== undefined);
        if (!item) continue;
        const change = side === 1 ? item.change : null;
        motif.body.position.set(item.x, item.y, 0);
        motif.body.scaling.setAll(change === 'klein' ? 0.62 : 1);
        motif.body.rotation.z = change === 'schief' ? 0.75 : 0;
        motif.extra.setEnabled(change !== 'ohne' && change !== 'farbe');
        motif.other?.setEnabled(change === 'farbe');
      }
      for (const [n, find] of (this.finds[side] ?? []).entries()) {
        const item = logic.items[logic.shown[n] ?? -1];
        find.setEnabled(phase === 'loesen' && item !== undefined);
        if (item) find.position.set(item.x, item.y, -0.35);
      }
    }
    for (const [index, seeker] of logic.seekers.entries()) {
      const item = logic.items[seeker.at];
      for (const lens of this.lenses.get(seeker.slot) ?? []) {
        lens.setEnabled(phase === 'fragen' && item !== undefined && seeker.stamps > 0);
        if (!item) continue;
        // Weich weiterrücken, aber zügig.
        const pull = Math.min(1, dt * 22);
        lens.position.x += (item.x - lens.position.x) * pull;
        lens.position.y += (item.y - lens.position.y) * pull;
      }
      const figure = this.figures.get(seeker.slot);
      figure?.place(
        (index - (logic.seekers.length - 1) / 2) * 2.4,
        -1.9,
        phase === 'fragen' ? 0 : Math.PI,
      );
      const done = phase === 'fragen' && seeker.stamps === 0;
      figure?.show(
        { stunned: phase === 'loesen' && seeker.gain < 0, dashing: done, moving: false },
        dt,
        this.over,
      );
    }
  }
}

/** Lupe: Ring mit Griff in Slot-Farbe, jeder Slot etwas größer als der vorige, Griff in seiner Ecke. */
function buildLens(
  stage: MinigameStage,
  player: Sdk.MinigamePlayer,
  parent: TransformNode,
  side: number,
) {
  const { color: slotColor, slot } = player;
  const size = 1.18 + slot * 0.13;
  const [cornerX, cornerY] = CROSSHAIR_CORNERS[slot];
  const reach = size * 0.355;
  const key = `${String(side)}-${String(slot)}`;
  const parts: readonly PropPart[] = [
    ['ring', [size, 0.14], '#2b2426', [0, 0, 0.03], { detail: 26, rot: [UP] }],
    ['ring', [size, 0.1], SLOT_COLOR, [0, 0, -0.04], { detail: 26, rot: [UP], emissive: 0.5 }],
  ];
  const lens = buildProp(stage, 'lupe', parts, key, { parent, slotColor, z: -0.4 - slot * 0.05 });
  const plate = {
    parent: lens,
    x: cornerX * (reach + 0.14),
    y: cornerY * (reach + 0.14),
    z: -0.08,
    radius: 0.25,
  };
  buildSlotPlate(stage, player, plate, `lupe-${key}`);
  return lens;
}

export const fehlerbild: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Fehlerbild(),
};
