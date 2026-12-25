/**
 * Senf oder Ketchup (MG-223) – Ansicht: vier Förderbänder untereinander, von oben. Unter den Tuben
 * landet die Soße; die Marke links davon zeigt je Tube, wo das Würstchen beim Drücken liegen muss,
 * und wandert mit jedem Druck weiter nach links. Zickzack = Senf, Tropfen = Ketchup.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  GoodsPools,
  KitMinigame,
  SLOT_COLOR,
  SlotFigure,
  buildArena,
  buildProp,
  compactPool,
  createCamera,
  mergedPool,
  type MinigameStage,
  type NodePool,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { SenfBot } from './bot.ts';
import { SENF_ODER_KETCHUP_INFO as INFO } from './info.ts';
import { SENF_RULES as R, SenfLogic, type SenfEvent, type Stand } from './logic.ts';

const ROW = 2.55;
const STAND = arenaLayout({ form: 'eckig', halfX: 8.2, halfZ: 5.2 });
/** Unter den Tuben, linkes Bandende und Bandtempo (m/s). */
const NOZZLE = 3.2;
const LEFT = -7.6;
const RIGHT = 5.2;
const SPEED = (NOZZLE - LEFT) / R.travelS;
const LACK = { finish: 'lack', detail: 14 } as const;
const MATT = { finish: 'matt', detail: 12 } as const;
const SAUCE = ['#ffd43b', '#e03131'] as const;
const Z = [0.62, -0.62] as const;

const BELT: readonly PropPart[] = [
  ['box', [RIGHT - LEFT + 0.5, 0.2, 2.1], SLOT_COLOR, [(LEFT + RIGHT) / 2, 0.08, 0], LACK],
  ['box', [RIGHT - LEFT + 0.3, 0.22, 1.8], '#4a4a55', [(LEFT + RIGHT) / 2, 0.1, 0], MATT],
];
const SLAT: readonly PropPart[] = [['box', [0.08, 0.03, 1.7], '#6b7280', [0, 0.22, 0], MATT]];
const BUN: readonly PropPart[] = [
  ['ball', [1.15, 0.4, 0.86], '#e0a458', [0, 0.32, 0], MATT],
  ['ball', [1.36, 0.34, 0.36], '#a63d1f', [0, 0.5, 0], LACK],
];
/** Zeichen der Soßen: Zickzack und Tropfen, flach von oben zu sehen, etwa 1 m groß. */
const SIGNS: readonly (readonly PropPart[])[] = [
  [-1.5, -0.5, 0.5, 1.5].map((n): PropPart => {
    const rot = [0, (n + 1.5) % 2 === 0 ? 0.8 : -0.8];
    return ['box', [0.36, 0.1, 0.13], SAUCE[0], [n * 0.23, 0, 0], { ...LACK, rot, emissive: 0.25 }];
  }),
  [
    ['cyl', [0.5, 0.5, 0.1], SAUCE[1], [0, 0, -0.12], { ...LACK, emissive: 0.2 }],
    [
      'cyl',
      [0.5, 0.5, 0.1],
      SAUCE[1],
      [0, 0, 0.14],
      { finish: 'lack', emissive: 0.2, detail: 3, rot: [0, -Math.PI / 2] },
    ],
  ],
];
const FLAG: readonly PropPart[] = [
  ['box', [1.02, 0.05, 0.62], '#fffdf5', [0, 0, 0], { ...MATT, emissive: 0.25 }],
];
const TUBE = SAUCE.map((color): readonly PropPart[] => [
  ['cyl', [0.62, 0.62, 0.9], color, [0, 0.45, 0], LACK],
  ['cyl', [0.12, 0.5, 0.4], '#fffdf5', [0, 0.02, 0], LACK],
  ['cyl', [0.44, 0.44, 0.1], '#fffdf5', [0, 0.92, 0], MATT],
]);
/** Marke am Band: Pfeil zur Mitte in der Farbe der Tube, davor eine Linie quer. */
const MARK = SAUCE.map((color): readonly PropPart[] => [
  ['box', [0.14, 0.05, 0.9], color, [0, 0, 0], { ...LACK, emissive: 0.6 }],
  ['cyl', [0.44, 0.44, 0.06], color, [0, 0, 0], { ...LACK, emissive: 0.6, detail: 4 }],
]);
const BLOB = SAUCE.map((color): readonly PropPart[] => [
  ['ball', [0.5, 0.24, 0.42], color, [0, 0, 0], LACK],
]);

interface Kit {
  readonly z: number;
  readonly tubes: readonly TransformNode[];
  readonly marks: readonly TransformNode[];
}

class SenfOderKetchup extends KitMinigame<SenfLogic, SenfEvent> {
  private readonly kits = new Map<Slot, Kit>();
  private buns: NodePool<TransformNode> | null = null;
  private flags: NodePool<TransformNode> | null = null;
  private slats: NodePool<TransformNode> | null = null;
  private signs: GoodsPools | null = null;
  private blobs: GoodsPools | null = null;
  /** Rülpser je Tube (Schlüssel Slot × 10 + Tube). */
  private readonly burpAt = new Map<number, number>();

  constructor() {
    super(INFO, 'senf', SenfLogic, SenfBot);
  }

  protected async build(stage: MinigameStage, _logic: SenfLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'draufsicht', STAND, { zoom: 0.68 });
    await buildArena(stage, STAND, { ort: 'garten', kulisse: true });
    const count = ctx.players.length;
    this.slats = await mergedPool(stage, 'bandrippe', SLAT, count * 9);
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const z = ((count - 1) / 2 - index) * ROW;
      await stage.pace();
      buildProp(stage, 'foerderband', BELT, slot, { z, slotColor, compact: true });
      this.kits.set(slot, {
        z,
        tubes: TUBE.map((parts, n) => {
          const at = { x: NOZZLE, y: 1.2, z: z + (Z[n] ?? 0) * 0.95, scale: 0.85, compact: true };
          return buildProp(stage, 'tube', parts, `${slot}-${n}`, at);
        }),
        marks: MARK.map((parts, n) => buildProp(stage, 'druckmarke', parts, `${slot}-${n}`)),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
    this.buns = await compactPool(stage, 'wuerstchen', BUN, count * 5);
    this.flags = await mergedPool(stage, 'faehnchen', FLAG, count * 4);
    this.signs = await GoodsPools.create(stage, 'sossenzeichen', SIGNS, count * 3);
    this.blobs = await GoodsPools.create(stage, 'sosse', BLOB, count * 3);
  }

  protected input(slot: Slot, input: MinigameInput, logic: SenfLogic): SenfEvent | null {
    return input.type === 'press' ? logic.press(slot, input.button === 'a' ? 0 : 1) : null;
  }

  protected onEvent(event: SenfEvent, fx: Sdk.MinigameFx, logic: SenfLogic): void {
    const { sauce, slot, type } = event;
    const at = { x: NOZZLE, y: 0.9, z: this.kits.get(slot)?.z ?? 0 };
    switch (type) {
      case 'press':
        fx.sound('tick', { volume: 0.25, pitch: sauce === 0 ? 1.2 : 0.9 });
        return;
      case 'burp':
        this.burpAt.set(slot * 10 + sauce, logic.clock.time);
        fx.sound('bump', { volume: 0.5, pitch: 0.5 });
        fx.burst('smoke', { ...at, y: 1.8, z: at.z + Z[sauce] });
        return;
      case 'perfect':
        fx.sound('coin', { pitch: 1.2 });
        fx.burst('stars', at);
        return;
      case 'good':
        fx.sound('pop');
        return;
      case 'wrong':
        fx.sound('buzz', { volume: 0.4 });
        return;
      case 'spill':
        fx.sound('splash', { volume: 0.3 });
        fx.burst('splash', { ...at, y: 0.4 }, SAUCE[sauce]);
    }
  }

  protected sync(dt: number, logic: SenfLogic): void {
    const now = logic.clock.time;
    for (const pool of [this.signs, this.blobs]) pool?.begin();
    for (const pool of [this.slats, this.buns, this.flags]) pool?.recycle();
    for (const stand of logic.stands) this.syncStand(stand, logic, now, dt);
    for (const pool of [this.slats, this.buns, this.flags]) pool?.sweep();
    for (const pool of [this.signs, this.blobs]) pool?.end();
  }

  private syncStand(stand: Stand, logic: SenfLogic, now: number, dt: number): void {
    const { delay, slot, squirts, topped } = stand;
    const kit = this.kits.get(slot);
    if (!kit) return;
    const { marks, tubes, z } = kit;
    const pitch = (RIGHT - LEFT) / 9;
    for (let n = 0; n < 9; n++) {
      const x = LEFT + ((n * pitch + now * SPEED) % (RIGHT - LEFT));
      this.slats?.acquire(slot * 100 + n).position.set(x, 0, z);
    }
    for (const { at, giant, index, sauce } of logic.sausages) {
      const x = NOZZLE + (now - at) * SPEED;
      if (x < LEFT || x > RIGHT) continue;
      const key = slot * 1000 + index;
      const size = giant ? 1.4 : 0.95;
      const bun = this.buns?.acquire(key);
      bun?.position.set(x, 0, z);
      bun?.scaling.setAll(size);
      const result = topped.get(index);
      if (result) {
        // Die Soße liegt jetzt darauf; bei der falschen fehlt das Zeichen.
        const kind = result === 'wrong' ? 1 - sauce : sauce;
        this.blobs?.put(kind, key, { x, y: 0.72 * size, z }, size * 1.2);
        continue;
      }
      this.flags?.acquire(key).position.set(x, 1, z + 0.62);
      this.signs?.put(sauce, key, { x, y: 1.08, z: z + 0.62 }, 0.82);
    }
    for (const [n, mark] of marks.entries()) {
      mark.position.set(NOZZLE - (delay[n] ?? 0) * SPEED, 0.28, z + (Z[n] ?? 0) * 0.75);
      const tube = tubes[n];
      const burp = now - (this.burpAt.get(slot * 10 + n) ?? -9);
      const queued = squirts.some(({ sauce }) => sauce === n);
      const swell = 0.85 + ((delay[n] ?? 0) - R.delay) * 0.5 + (queued ? 0.12 : 0);
      tube?.scaling.set(swell, burp < 0.35 ? 0.6 : 0.85, swell);
    }
    for (const [n, { outAt, pressedAt, sauce }] of squirts.entries()) {
      // Der Klecks wandert in der Tube nach vorn, je voller, desto länger.
      const share = (now - pressedAt) / (outAt - pressedAt);
      const from = z + Z[sauce] * 0.95;
      const at = { x: NOZZLE, y: 2.1 - share, z: from + (z - from) * share };
      this.blobs?.put(sauce, slot * 1000 + 900 + n, at, 0.8);
    }
    const figure = this.figures.get(slot);
    figure?.place(RIGHT + 1.2, z, -Math.PI / 2);
    figure?.show({ stunned: false, moving: squirts.length > 0 }, dt, this.over);
  }
}

export const senfOderKetchup: Sdk.MinigameModule = {
  info: INFO,
  create: () => new SenfOderKetchup(),
};
