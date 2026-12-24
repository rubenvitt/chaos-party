/**
 * Angel-Auswurf (MG-067) – Ansicht: Steg am Teich, dahinter vier Bahnen Wasser mit Fischschatten.
 * Beim Laden wandert ein Ring übers Wasser, im Drill zeigt ein Pfeil, wohin man halten muss.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, throwArc, type Spot } from '@chaos-party/minigame-kit';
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
import { AngelBot } from './bot.ts';
import { ANGEL_AUSWURF_INFO as INFO } from './info.ts';
import { ANGEL_RULES as R, AngelLogic, castDepth, type AngelEvent, type Angler } from './logic.ts';

const POND = arenaLayout({ form: 'bahnen', lanes: 4, laneWidth: 3.6, length: 11 });
/** Der Steg liegt vorn, z der Logik beginnt an seiner Kante. */
const BASE = -4.6;
const PIER_Z = BASE - 0.5;
/** Ufer links und rechts. */
const EDGE = 6.9;
const WATER = '#8fe3ff';
const MATT = { finish: 'matt', detail: 12 } as const;
const LACK = { finish: 'lack', detail: 18 } as const;

const LAKE: readonly PropPart[] = [
  ['box', [15, 0.1, 10.6], '#3f9fd8', [0, 0.04, 0.9], LACK],
  ['box', [15, 0.35, 1.5], '#a8784a', [0, 0.2, PIER_Z - 0.2], MATT],
  ...[-5.6, -2, 2, 5.6].map((x): PropPart => [
    'box',
    [0.12, 0.05, 1.5],
    '#7a5230',
    [x, 0.39, PIER_Z - 0.2],
    MATT,
  ]),
];
/** Schatten unter Wasser, Kopf bei +x; die Größe kommt mit der Fischart. */
const SHADOW: readonly PropPart[] = [
  ['ball', [1.5, 0.04, 0.62], '#17507a', [0, 0, 0], { ...MATT, alpha: 0.8 }],
  ['cyl', [0.7, 0.7, 0.03], '#17507a', [-0.85, 0, 0], { detail: 3, alpha: 0.8 }],
];
const FISH: readonly PropPart[] = [
  ['ball', [1.3, 0.7, 0.55], '#ff9f43', [0, 0, 0], LACK],
  ['cyl', [0.1, 0.75, 0.5], '#ff7b1c', [-0.75, 0, 0], { ...LACK, detail: 4, rot: [0, 0, -1.57] }],
  ['ball', [0.24], '#ffffff', [0.42, 0.14, -0.22], LACK],
  ['ball', [0.12], '#2b2426', [0.46, 0.14, -0.32], LACK],
];
const ROD: readonly PropPart[] = [
  ['cyl', [0.07, 0.14, 2.3], '#7a5230', [0, 1.05, 0], MATT],
  ['cyl', [0.2, 0.2, 0.26], SLOT_COLOR, [0, 0.35, 0], LACK],
];
const FLOAT: readonly PropPart[] = [
  ['ball', [0.46, 0.5, 0.46], SLOT_COLOR, [0, 0.12, 0], { ...LACK, emissive: 0.4 }],
  ['ball', [0.36, 0.3, 0.36], '#ffffff', [0, 0.32, 0], LACK],
];
/** Schnur mit Länge 1 entlang z. */
const LINE: readonly PropPart[] = [['box', [0.05, 0.05, 1], '#ffffff', [0, 0, 0], MATT]];
const RING: readonly PropPart[] = [
  ['ring', [1.7, 0.16], SLOT_COLOR, [0, 0, 0], { ...LACK, detail: 26, emissive: 0.6 }],
];
/** Pfeil nach +x: dorthin gehört der Stick. */
const ARROW: readonly PropPart[] = [
  ['box', [0.8, 0.3, 0.1], '#fff27a', [0, 0, 0], { ...LACK, emissive: 0.7 }],
  [
    'cyl',
    [0, 0.85, 0.6],
    '#fff27a',
    [0.65, 0, 0],
    { detail: 3, rot: [0, 0, -1.57], emissive: 0.7 },
  ],
];
const FRAME: readonly PropPart[] = [['box', [2.1, 0.34, 0.1], '#2b2426', [0, 0, 0.08], MATT]];
const FILL: readonly PropPart[] = [
  ['box', [1, 0.24, 0.1], SLOT_COLOR, [0.5, 0, 0], { ...LACK, emissive: 0.6 }],
];
const SIZES = [0.75, 1.15, 1.8] as const;

type Gear = Record<
  'rod' | 'float' | 'line' | 'ring' | 'fish' | 'arrow' | 'frame' | 'fill',
  TransformNode
>;

/** Spannt die Schnur zwischen zwei Punkten. */
function stretch(node: TransformNode, a: Spot, b: Spot): void {
  const [dx, dy, dz] = [b.x - a.x, b.y - a.y, b.z - a.z];
  const length = Math.max(0.01, Math.hypot(dx, dy, dz));
  node.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  node.rotation.set(-Math.asin(dy / length), Math.atan2(dx, dz), 0);
  node.scaling.z = length;
}

class AngelAuswurf extends KitMinigame<AngelLogic, AngelEvent> {
  private readonly gears = new Map<Slot, Gear>();
  private shadows: TransformNode[] = [];

  constructor() {
    super(INFO, 'angel', AngelLogic, AngelBot);
  }

  protected async build(stage: MinigameStage, logic: AngelLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', POND, {
      position: { x: 0, y: 10.4, z: -14 },
      target: { x: 0, y: 0.6, z: -0.6 },
    });
    await buildArena(stage, POND, { ort: 'teich', kulisse: true });
    buildProp(stage, 'teichwasser', LAKE, 0);
    this.shadows = logic.fish.map(({ id }) => buildProp(stage, 'fischschatten', SHADOW, id));
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      const x = logic.angler(slot)?.x ?? 0;
      await stage.pace();
      const own = { slotColor, hidden: true };
      const frame = buildProp(stage, 'drillrahmen', FRAME, slot, { x, y: 3.1, z: BASE, ...own });
      this.gears.set(slot, {
        rod: buildProp(stage, 'angelrute', ROD, slot, {
          x: x + 0.45,
          y: 0.9,
          z: PIER_Z,
          slotColor,
        }),
        float: buildProp(stage, 'schwimmer', FLOAT, slot, own),
        line: buildProp(stage, 'angelschnur', LINE, slot, own),
        ring: buildProp(stage, 'wurfring', RING, slot, { x, y: 0.16, ...own }),
        fish: buildProp(stage, 'fisch', FISH, slot, own),
        arrow: buildProp(stage, 'gegenpfeil', ARROW, slot, own),
        frame,
        fill: buildProp(stage, 'drillbalken', FILL, slot, { parent: frame, x: -1, slotColor }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: AngelLogic) {
    if (input.type === 'move') return logic.setStick(slot, input.x);
    if (input.type === 'pick' || input.button !== 'a') return null;
    return input.type === 'press' ? logic.press(slot) : logic.release(slot);
  }

  protected override status(slot: Slot, logic: AngelLogic) {
    const who = logic.angler(slot);
    if (who?.phase === 'nass') return 'baden gegangen';
    if (who?.phase !== 'drill') return undefined;
    const kg = String(R.kinds[who.kind]?.kg ?? 1);
    return logic.counters(who) ? `${kg} kg: kurbeln!` : `${kg} kg: Stick!`;
  }

  protected onEvent({ type, who }: AngelEvent, fx: Sdk.MinigameFx): void {
    const at = { x: who.x, y: 0.4, z: who.bobZ + BASE };
    switch (type) {
      case 'cast': {
        fx.sound('whoosh', { volume: 0.45, pitch: 0.9 });
        return;
      }
      case 'plop': {
        fx.sound('pop', { volume: 0.3, pitch: 0.8 });
        fx.burst('splash', at, WATER);
        return;
      }
      case 'bite': {
        fx.sound('buzz', { volume: 0.4, pitch: 1.3 });
        fx.burst('splash', at, WATER);
        return;
      }
      case 'tap': {
        fx.sound('tick', { volume: 0.18, pitch: 0.9 + who.progress * 0.6 });
        return;
      }
      case 'turn': {
        fx.sound('tick', { volume: 0.3, pitch: 1.8 });
        return;
      }
      case 'catch': {
        fx.sound('coin', { pitch: 1.4 - who.kind * 0.25 });
        const pier = { x: who.x, y: 1.6, z: BASE };
        fx.burst(
          who.kind === 2 ? 'confetti' : 'stars',
          pier,
          this.figures.get(who.slot)?.player.color,
        );
        return;
      }
      case 'escape': {
        fx.sound('lose', { volume: 0.25, pitch: 1.4 });
        return;
      }
      case 'splash': {
        fx.sound('splash', { volume: 0.7 });
        fx.burst('splash', { x: who.x, y: 0.5, z: BASE + 1 }, WATER);
        fx.shake(0.15);
      }
    }
  }

  protected sync(dt: number, logic: AngelLogic): void {
    const now = logic.clock.time;
    for (const { dir, id, kind, x, z } of logic.fish) {
      const node = this.shadows[id];
      node?.position.set(x, 0.12, z + BASE);
      node?.rotation.set(0, (dir > 0 ? 0 : Math.PI) + Math.sin(now * 5 + id) * 0.12, 0);
      // Am Rand taucht der Schatten auf und ab, statt über das Ufer zu schwimmen.
      const seen = Math.min(1, (EDGE - Math.abs(x)) / 1.1);
      node?.scaling.setAll((SIZES[kind] ?? 1) * Math.max(0.1, seen));
      node?.setEnabled(seen > 0.1);
    }
    for (const who of logic.anglers) this.syncOne(who, now, dt, logic);
  }

  private syncOne(who: Angler, now: number, dt: number, logic: AngelLogic): void {
    const gear = this.gears.get(who.slot);
    const figure = this.figures.get(who.slot);
    if (!gear || !figure) return;
    const { castFrom, dir, kind, phase, power, progress, x } = who;
    const { arrow, fill, fish, float, frame, line, ring, rod } = gear;
    const fights = phase === 'drill' && !this.over;
    const wet = phase === 'nass' && !this.over;
    ring.setEnabled(phase === 'laden' && !this.over);
    ring.position.z = castDepth(power) + BASE;
    // Rute: weit nach hinten beim Laden, gebogen nach vorn im Drill.
    rod.rotation.x = phase === 'laden' ? -0.5 - power * 0.7 : fights ? 0.95 : 0.55;
    rod.rotation.z = fights ? dir * 0.35 : 0;
    const lean = rod.rotation.x;
    const tip = {
      x: x + 0.45 - Math.sin(rod.rotation.z) * 2.1,
      y: 0.9 + Math.cos(lean) * 2.1,
      z: PIER_Z + Math.sin(lean) * 2.1,
    };
    const out = phase === 'wurf' || phase === 'warten' || phase === 'holen' || fights;
    const water = { x, y: 0.2 + Math.sin(now * 4 + x) * 0.05, z: who.bobZ + BASE };
    let bob: Spot = water;
    if (phase === 'wurf') bob = throwArc(tip, water, Math.min(1, (now - castFrom) / R.castS), 1.4);
    if (phase === 'holen')
      bob = throwArc(water, tip, 1 - Math.max(0, who.until - now) / R.reelS, 0.3);
    if (fights) {
      // Der Fisch rückt mit dem Fortschritt an den Steg und zerrt zur Seite.
      const near = Math.max(0, Math.min(1, progress));
      const z = water.z + (BASE + 0.9 - water.z) * near;
      bob = { x: x + dir * 0.55 + Math.sin(now * 9) * 0.12, y: 0.35, z };
      fish.position.set(bob.x, 0.4 + Math.abs(Math.sin(now * 8)) * 0.3, z);
      fish.rotation.set(0, dir > 0 ? 0 : Math.PI, Math.sin(now * 12) * 0.25);
      fish.scaling.setAll(SIZES[kind] ?? 1);
      arrow.position.set(x - dir * 0.2, 2.45, BASE + 0.2);
      arrow.rotation.z = dir > 0 ? Math.PI : 0;
      arrow.scaling.setAll(logic.counters(who) ? 0.75 : 1.1 + Math.sin(now * 14) * 0.15);
      fill.scaling.x = Math.max(0.01, near * 2);
    }
    for (const node of [fish, arrow, frame]) node.setEnabled(fights);
    float.setEnabled(out && !fights && !this.over);
    float.position.set(bob.x, bob.y, bob.z);
    line.setEnabled(out && !this.over);
    stretch(line, tip, bob);
    rod.setEnabled(!wet);
    figure.place(x, wet ? BASE + 1.1 : PIER_Z - 0.2, this.over ? Math.PI : 0, wet ? -0.5 : 0.38);
    figure.show({ stunned: wet, moving: false, dashing: phase === 'wurf' }, dt, this.over);
  }
}

export const angelAuswurf: Sdk.MinigameModule = {
  info: INFO,
  create: () => new AngelAuswurf(),
};
