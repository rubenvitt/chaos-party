/**
 * Nussregen-Netz (MG-001) – Ansicht: Garten von der Seite unter einer Baumkrone mit drei
 * Eichhörnchen. Nüsse (Requisiten `eichel`, `eichel-faul`) fliegen sichtbar im Bogen (Schatten am
 * Landepunkt), jede Figur trägt einen Kescher (Requisit `kescher`, Reif in Slot-Farbe): im
 * Weit-Schwung gestreckt, lahm am Boden. Logik in `logic.ts`.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, isLaneMoving, warningProgress } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  NodePool,
  SLOT_COLOR,
  SlotFigure,
  buildArena,
  buildParts,
  buildProp,
  createCamera,
  placeProp,
  type MinigameStage,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { NussBot } from './bot.ts';
import { NUSSREGEN_NETZ_INFO as INFO } from './info.ts';
import {
  NUSS_RULES as R,
  NussLogic,
  SQUIRRELS,
  netX,
  nutPosition,
  type Catcher,
  type NussEvent,
} from './logic.ts';

const ARENA = arenaLayout({ form: 'eckig', halfX: R.halfX + 0.6, halfZ: 1.2 });
const BROWN = '#8a5a3c';
/** Eicheln in Spielgröße (Modell 0,26 × 0,38 m → ≈ 0,57 × 0,84 m). */
const NUT_SCALE = 2.2;
/** Kescher in Spielgröße: Reif ≈ `R.reach * 2` (Modell-Reif 0,64 m außen, Mittellinie ≈ 0,6 m). */
const NET_SCALE = (R.reach * 2) / 0.6;
/** Reif-Mitte im Kescher-Modell (Meter): vorn über dem Netzbeutel, vorn leicht angehoben. */
const HOOP = { y: 0.32, z: 0.415, tilt: 0.15 } as const;

const MATT = { finish: 'matt' } as const;
const ROUND = { ...MATT, detail: 10 } as const;
const GLOW = { emissive: 0.25, detail: 24, rot: [HOOP.tilt] } as const;
/** Eigener Reif in Slot-Farbe über dem Modell-Reif (das Modell hat kein `akzent`). */
const SLOT_HOOP: readonly PropPart[] = [
  ['ring', [R.reach * 2, 0.1], SLOT_COLOR, [0, R.netY, 0], GLOW],
];
const STINK = [0, 1, 2].map((n): PropPart => {
  const at = [Math.cos(n * 2.1) * 0.35, n * 0.12, Math.sin(n * 2.1) * 0.35];
  return ['ball', [0.35], '#9bbf3a', at, { ...ROUND, alpha: 0.7 }];
});
const SPOT: readonly PropPart[] = [['disc', [0.8], '#3a2a1c', [], { alpha: 0.4 }]];
const SQUIRREL: readonly PropPart[] = [
  ['ball', [0.55, 0.7, 0.5], '#c8662a', [0, 0, 0], ROUND],
  ['ball', [0.42], '#d9773a', [0.18, 0.5, -0.05], ROUND],
  ['ball', [0.4, 0.95, 0.4], '#e08a48', [-0.4, 0.45, 0.05], { ...ROUND, rot: [0, 0, 0.5] }],
  ['ball', [0.09], '#1d1410', [0.08, 0.56, -0.24], ROUND],
  ['ball', [0.09], '#1d1410', [0.28, 0.56, -0.24], ROUND],
];
const LEAVES = ['#4f9a3a', '#5fae45', '#3f8a32'];
const TREE: readonly PropPart[] = [
  ['cyl', [1.4, 1.4, 7], BROWN, [-9.5, 3.5, 3], MATT],
  ...SQUIRRELS.map((x): PropPart => {
    const rot = [Math.PI / 2, 0.4, 0];
    return ['cyl', [0.35, 0.35, 3], BROWN, [x, R.crownY - 0.75, 1], { ...MATT, rot }];
  }),
  ...Array.from({ length: 9 }, (_, n): PropPart => {
    const at = [-10 + n * 2.5, 6.6 + (n % 2) * 0.7, 2.8];
    return ['ball', [4.2, 2.6, 2.6], LEAVES[n % 3] ?? BROWN, at, ROUND];
  }),
];

/** Vorräte: gute Nüsse, faule Nüsse, Schatten am Landepunkt. */
const GOOD = 0;
const ROTTEN = 1;
const SHADOW = 2;

class NussregenNetz extends KitMinigame<NussLogic, NussEvent> {
  private readonly nets = new Map<Slot, { net: TransformNode; stink: TransformNode }>();
  private squirrels: TransformNode[] = [];
  private readonly thrownAt = SQUIRRELS.map(() => -10);
  private pools: NodePool<TransformNode>[] = [];

  constructor() {
    super(INFO, 'nuss', NussLogic, NussBot);
  }

  protected async build(stage: MinigameStage, _logic: NussLogic, ctx: Sdk.MinigameContext) {
    // Näher und höher als die Vorlage: Figuren und Baumkrone sollen das Bild füllen.
    createCamera(stage, 'seite', ARENA, { zoom: 0.664, targetY: 3 });
    await buildArena(stage, ARENA, { ort: 'garten' });
    buildParts(stage, stage.node('baum'), TREE, 'baum', 0);
    await stage.pace();
    this.squirrels = SQUIRRELS.map((x, index) => {
      const at = { x, y: R.crownY - 0.3, z: 0.6, scale: 1.5 };
      return buildProp(stage, 'eichhoernchen', SQUIRREL, index, at);
    });
    // Kulisse am Rasenrand: Gießkanne am Stamm, Blumentopf rechts (ohne Rolle, nur Bild).
    placeProp(stage, 'giesskanne', { x: -8.3, z: 1.4, turn: Math.PI + 0.6, scale: 1.8 });
    placeProp(stage, 'blumentopf', { x: 8.7, z: 1.2, turn: Math.PI, scale: 1.8 });
    for (const player of ctx.players) {
      const figure = await SlotFigure.create(stage, player, { badgeHeight: 2.5 });
      this.figures.set(player.slot, figure);
      this.nets.set(player.slot, createNet(stage, player));
    }
    this.pools = [
      new NodePool(() => createNut(stage, GOOD)),
      new NodePool(() => createNut(stage, ROTTEN)),
      new NodePool(() => buildProp(stage, 'nussschatten', SPOT, stage.count)),
    ];
    for (const pool of this.pools) await pool.warm(stage, 5);
  }

  protected input(slot: Slot, input: MinigameInput, logic: NussLogic): NussEvent | null {
    if (input.type === 'move') logic.setStick(slot, input.x);
    const swings = input.type === 'press' && input.button === 'a' && logic.swing(slot);
    return swings ? { type: 'swing' } : null;
  }

  protected override status(slot: Slot, logic: NussLogic) {
    const now = logic.clock.time;
    const catcher = logic.catcher(slot);
    if (catcher && now < catcher.lameUntil) return 'lahm';
    return catcher && now < catcher.stinkUntil ? 'stinkt!' : undefined;
  }

  protected override banner(logic: NussLogic) {
    return logic.clock.finale ? 'Nusssturm!' : undefined;
  }

  protected onEvent(event: NussEvent, fx: Sdk.MinigameFx, logic: NussLogic): void {
    const now = logic.clock.time;
    if (event.type === 'swing' || event.type === 'finale') {
      fx.sound(event.type === 'swing' ? 'whoosh' : 'buzz');
      return;
    }
    const { nut } = event;
    const pool = this.pools[nut.rotten ? ROTTEN : GOOD];
    if (event.type === 'spawn') {
      this.thrownAt[nut.from] = now;
      pool?.acquire(nut.id);
      this.pools[SHADOW]?.acquire(nut.id).position.set(nut.x, 0.03, 0);
      return;
    }
    pool?.release(nut.id);
    this.pools[SHADOW]?.release(nut.id);
    const at = { ...nutPosition(nut, now), z: 0 };
    if (event.type !== 'catch') fx.sound('pop', { volume: 0.35, pitch: 0.7 });
    else if (nut.rotten) {
      fx.sound('buzz', { volume: 0.7 });
      fx.burst('smoke', at, '#9bbf3a');
    } else {
      fx.sound('coin', { pitch: 0.7 + event.points / 25 });
      if (event.points >= 9) fx.burst('sparkle', at);
    }
  }

  protected sync(dt: number, logic: NussLogic): void {
    const now = logic.clock.time;
    for (const catcher of logic.catchers) this.syncCatcher(catcher, now, dt);
    if (this.over) for (const pool of this.pools) pool.releaseAll();
    for (const nut of logic.nuts) {
      const node = this.pools[nut.rotten ? ROTTEN : GOOD]?.get(nut.id);
      const at = nutPosition(nut, now);
      node?.position.set(at.x, at.y, at.z);
      if (node) node.rotation.z = now * (nut.rotten ? 9 : 4);
      this.pools[SHADOW]?.get(nut.id)?.scaling.setAll(0.4 + warningProgress(nut, now) * 0.8);
    }
    for (const [index, squirrel] of this.squirrels.entries()) {
      const since = now - (this.thrownAt[index] ?? -10);
      squirrel.rotation.z = since < 0.35 ? Math.sin((since / 0.35) * Math.PI) * 0.6 : 0;
      squirrel.position.y = R.crownY - 0.3 + Math.abs(Math.sin(now * 3 + index)) * 0.08;
    }
  }

  private syncCatcher(catcher: Catcher, now: number, dt: number): void {
    const { x, z, facing, slot } = catcher;
    const swinging = now < catcher.swingUntil;
    const lame = !swinging && now < catcher.lameUntil;
    const moving = now >= catcher.lameUntil && isLaneMoving(catcher);
    const figure = this.figures.get(slot);
    figure?.place(x, z, (facing * Math.PI) / 2);
    figure?.show({ stunned: lame, dashing: swinging, moving }, dt, this.over);
    const view = this.nets.get(slot);
    if (!view) return;
    // Weit-Schwung: Kescher über den ganzen Schwungbereich gestreckt; lahm: am Boden.
    const netAt = swinging ? x + (facing * R.swingReach) / 2 : netX(catcher);
    view.net.position.set(netAt, lame ? -0.6 : 0, z);
    view.net.scaling.x = swinging ? R.swingReach / 1.2 : 1;
    view.net.rotation.z = lame ? facing * 0.5 : 0;
    view.stink.setEnabled(now < catcher.stinkUntil && !this.over);
    view.stink.position.set(x, 2.1, z);
    view.stink.rotation.y += dt * 2;
  }
}

/** Kescher (Knoten = Reif-Mitte am Boden: Lage, Streckung, Kippen) und Stinkwolke. */
function createNet(stage: MinigameStage, { slot, color }: Sdk.MinigamePlayer) {
  const net = buildProp(stage, 'kescher', SLOT_HOOP, slot, { slotColor: color });
  // Vorderseite (+Z, Reif) zur Kamera, Stiel nach hinten; Reif-Mitte über dem Knoten.
  const at = { y: R.netY - HOOP.y * NET_SCALE, z: HOOP.z * NET_SCALE, turn: Math.PI };
  placeProp(stage, 'kescher', { ...at, parent: net, scale: NET_SCALE });
  return { net, stink: buildProp(stage, 'stinkwolke', STINK, slot, { hidden: true }) };
}

/** Der Rollen-Knoten ist die Mitte der Eichel (dreht im Flug darum), das Requisit hängt darunter. */
function createNut(stage: MinigameStage, kind: typeof GOOD | typeof ROTTEN): TransformNode {
  const id = kind === ROTTEN ? 'eichel-faul' : 'eichel';
  const nut = stage.node('nuss', id);
  placeProp(stage, id, { parent: nut, y: -0.19 * NUT_SCALE, scale: NUT_SCALE });
  return nut;
}

export const nussregenNetz: Sdk.MinigameModule = {
  info: INFO,
  create: () => new NussregenNetz(),
};
