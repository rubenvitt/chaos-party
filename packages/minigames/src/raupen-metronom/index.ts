/**
 * Raupen-Metronom (MG-036) – Ansicht: vier hohe Stängel von der Seite, auf jedem reitet eine Figur
 * ihre Raupe nach oben. Das nächste Blatt wächst bis zum Schlag auf seine volle Größe. Nachts
 * verschwinden die Blätter, dann zeigen nur noch Ton und Fühler die Seite.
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
import { RaupenBot } from './bot.ts';
import { RAUPEN_METRONOM_INFO as INFO } from './info.ts';
import {
  RAUPEN_RULES as R,
  RaupenLogic,
  type RaupenEvent,
  type Caterpillar,
  type Leaf,
} from './logic.ts';

const MEADOW = arenaLayout({ form: 'bahnen', lanes: 4, laneWidth: 2.7, length: 4 });
/** Höhe der Stängel, davon steht die Figur anfangs auf `foot`. */
const TALL = 6.4;
const foot = (score: number) => 0.7 + (Math.min(score, R.top) / R.top) * (TALL - 1.7);
const LEAF = '#58b947';
const DEW = '#7fe0ff';
const MATT = { finish: 'matt', detail: 14 } as const;
const LACK = { finish: 'lack', detail: 14 } as const;

const STEM: readonly PropPart[] = [
  ['cyl', [0.2, 0.32, TALL], '#3f9a3a', [0, TALL / 2, 0.5], MATT],
  ['ball', [0.9, 0.9, 0.4], '#ffc21f', [0, TALL + 0.1, 0.5], { ...LACK, emissive: 0.3 }],
  ...[0, 1, 2, 3, 4, 5].map((n): PropPart => {
    const a = (n / 6) * Math.PI * 2;
    const at = [Math.cos(a) * 0.62, TALL + 0.1 + Math.sin(a) * 0.62, 0.55];
    return ['ball', [0.62, 0.62, 0.2], SLOT_COLOR, at, LACK];
  }),
  ['cyl', [1.5, 1.7, 0.24], '#7a5230', [0, 0.1, 0.4], MATT],
];
/** Raupe: vier Kugeln hintereinander den Stängel hinunter, oben der Kopf mit Augen. */
const BODY: readonly PropPart[] = [
  ...[0, 1, 2].map((n): PropPart => {
    const color = n % 2 ? '#a8e063' : SLOT_COLOR;
    return ['ball', [0.72 - n * 0.06], color, [n % 2 ? 0.08 : -0.08, -0.3 - n * 0.4, 0.25], LACK];
  }),
];
const FEELER: readonly PropPart[] = [
  ['cyl', [0.05, 0.05, 0.6], '#3a2415', [0, 0.3, 0], MATT],
  ['ball', [0.2], '#ffd43b', [0, 0.65, 0], { ...LACK, emissive: 0.5 }],
];
/** Blatt, wächst vom Stängel (Ursprung) nach +X. */
const leaf = (color: string): readonly PropPart[] => [
  ['ball', [1, 0.14, 0.55], color, [0.62, 0, 0], { ...LACK, emissive: 0.15 }],
  ['box', [0.95, 0.05, 0.06], '#2f7d32', [0.55, 0.07, 0], MATT],
];
const DROP: readonly PropPart[] = [
  ['ball', [0.42, 0.5, 0.42], DEW, [0, 0, 0], { finish: 'glanz', emissive: 0.6, detail: 14 }],
];
/** Nachtvorhang hinter den Stängeln mit Mond und Sternen. */
const NIGHT: readonly PropPart[] = [
  ['box', [30, 16, 0.1], '#141a44', [0, 6, 2.2], { alpha: 0.82 }],
  ['ball', [1.7, 1.7, 0.2], '#fff3b0', [5.6, 8, 2], { emissive: 0.9, detail: 20 }],
  ...[-6.4, -4.4, -1.4, 1.6, 3.2, 7].map((x, n): PropPart => {
    return [
      'ball',
      [0.16],
      '#ffffff',
      [x, 6.6 + ((n * 7) % 5) * 0.55, 2],
      { emissive: 1, detail: 6 },
    ];
  }),
];

interface Climber {
  readonly body: TransformNode;
  readonly drop: TransformNode;
  readonly sides: Readonly<Record<'a' | 'b', { leaf: TransformNode; feeler: TransformNode }>>;
}

class RaupenMetronom extends KitMinigame<RaupenLogic, RaupenEvent> {
  private readonly climbers = new Map<Slot, Climber>();
  private night: TransformNode | null = null;

  constructor() {
    super(INFO, 'raupe', RaupenLogic, RaupenBot);
  }

  protected async build(stage: MinigameStage, _logic: RaupenLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'seite', MEADOW, { zoom: 0.88, targetY: 4.3 });
    await buildArena(stage, MEADOW, { ort: 'wald', kulisse: true });
    this.night = stage.node('nacht');
    buildParts(stage, this.night, NIGHT, 'nacht', 0);
    this.night.setEnabled(false);
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const x = this.lane(index, ctx.players.length);
      const stem = stage.node('staengel');
      stem.position.x = x;
      buildParts(stage, stem, STEM, 'staengel', slot, slotColor);
      const side = (key: 'a' | 'b') => {
        const turn = key === 'a' ? Math.PI : 0;
        return {
          leaf: buildProp(stage, 'blatt', leaf(LEAF), `${String(slot)}${key}`, { x, turn }),
          feeler: buildProp(stage, 'fuehler', FEELER, `${String(slot)}${key}`, { x }),
        };
      };
      this.climbers.set(slot, {
        body: buildProp(stage, 'raupe', BODY, slot, { x, slotColor }),
        drop: buildProp(stage, 'tautropfen', DROP, slot, { x, hidden: true }),
        sides: { a: side('a'), b: side('b') },
      });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  private lane(index: number, count: number): number {
    return (index - (count - 1) / 2) * 2.7 + 0.5;
  }

  protected input(slot: Slot, input: MinigameInput, logic: RaupenLogic): RaupenEvent | null {
    return input.type === 'press' ? logic.press(slot, input.button) : null;
  }

  protected override status(slot: Slot, logic: RaupenLogic) {
    return (logic.crawler(slot)?.hiccupUntil ?? 0) > logic.clock.time ? 'Hicks!' : undefined;
  }

  protected override banner(logic: RaupenLogic) {
    return logic.night ? 'Nacht: hinhören!' : undefined;
  }

  protected onEvent(event: RaupenEvent, fx: Sdk.MinigameFx): void {
    switch (event.type) {
      case 'call': {
        // Tief = links, hoch = rechts. Der wichtigste Ton des Spiels, darum laut.
        fx.sound('pop', { volume: 0.8, pitch: event.leaf.side === 'a' ? 0.6 : 1.5 });
        return;
      }
      case 'beat': {
        fx.sound('tick', { volume: 0.25 });
        return;
      }
      case 'night': {
        fx.sound('whoosh', { pitch: 0.5 });
        return;
      }
      case 'climb': {
        if (event.dew) fx.sound('coin');
        if (event.grade === 'perfect' || event.dew)
          fx.burst('sparkle', this.at(event.slot), event.dew ? DEW : LEAF);
        return;
      }
      case 'slip': {
        fx.sound('hit', { volume: 0.35, pitch: 1.4 });
        fx.burst('dust', this.at(event.slot), LEAF);
        return;
      }
      case 'top': {
        fx.sound('cheer');
        fx.burst('confetti', this.at(event.slot));
      }
    }
  }

  private at(slot: Slot) {
    const at = this.figures.get(slot)?.root.position;
    return { x: at?.x ?? 0, y: (at?.y ?? 0) + 1, z: 0 };
  }

  protected sync(dt: number, logic: RaupenLogic): void {
    this.night?.setEnabled(logic.night);
    for (const [index, who] of logic.crawlers.entries()) {
      const next = logic.leaves.find((entry) => entry.id > who.done);
      this.syncOne(who, this.lane(index, logic.crawlers.length), next, logic, dt);
    }
  }

  private syncOne(
    who: Caterpillar,
    x: number,
    next: Leaf | undefined,
    logic: RaupenLogic,
    dt: number,
  ): void {
    const now = logic.clock.time;
    const figure = this.figures.get(who.slot);
    const climber = this.climbers.get(who.slot);
    if (!figure || !climber) return;
    const step = who.stepAt < 0 ? 0 : Math.max(0, 1 - (now - who.stepAt) / 0.22);
    // Weich zur neuen Höhe, damit jeder Schritt zu sehen ist.
    const goal = foot(logic.board.get(who.slot));
    const y = figure.root.position.y + (goal - figure.root.position.y) * Math.min(1, dt * 9);
    const lean = (who.side === 'a' ? -1 : 1) * step * 0.24;
    figure.place(x + lean, -0.35, Math.PI, y);
    figure.show({ stunned: now < who.hiccupUntil, moving: false }, dt, this.over);
    climber.body.position.set(x + lean * 0.5, y + 0.1, 0);
    climber.body.scaling.y = 1 + step * 0.2;
    const grown = next ? Math.max(0, Math.min(1, 1 - (next.at - now) / logic.beat.interval)) : 0;
    for (const key of ['a', 'b'] as const) {
      const { leaf: blade, feeler } = climber.sides[key];
      const called = next?.side === key && !this.over;
      const side = key === 'a' ? -1 : 1;
      blade.setEnabled(called && !logic.night);
      blade.position.set(x + side * 0.3, y + 0.85, -0.5);
      blade.scaling.setAll(0.5 + grown * 0.75);
      feeler.position.set(x + lean + side * 0.3, y + 1.5, -0.2);
      // Der Fühler auf der richtigen Seite zuckt: auch nachts und ohne Ton zu erkennen.
      feeler.rotation.z = -side * (0.35 + (called ? 0.5 + Math.sin(now * 28) * 0.18 : 0));
    }
    climber.drop.setEnabled(next?.dew === true && !this.over);
    climber.drop.position.set(x, y + 2.95, -0.1);
  }
}

export const raupenMetronom: Sdk.MinigameModule = {
  info: INFO,
  create: () => new RaupenMetronom(),
};
