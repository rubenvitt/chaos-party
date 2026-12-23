/**
 * Matschmaler (MG-121) – Ansicht: Wiese als Raster schräg von vorn. Jedes Feld ist ein
 * Matschfleck in Slot-Farbe **und** Slot-Muster (voll, Raute, Tupfen, Streifen), damit die
 * Wiese auch ohne Farbsehen lesbar bleibt. Regen: Wolke (Requisit `regenwolke`) und blauer
 * Streifen. Neben der Wiese steht je Slot ein Matscheimer (Requisit, Matsch in Slot-Farbe) an
 * der Startecke. Logik in `logic.ts`.
 */
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { walkerFigureState, type Hazard } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  SlotFigure,
  buildArena,
  buildProp,
  createCamera,
  mix,
  placeProp,
  type MinigameStage,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import { markVisual } from '@chaos-party/minigame-sdk/babylon';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { MatschBot } from './bot.ts';
import { MATSCHMALER_INFO as INFO } from './info.ts';
import {
  FIELDS,
  MATSCH_ARENA,
  MATSCH_RULES as R,
  MatschLogic,
  type MatschEvent,
  type Owner,
} from './logic.ts';

const MUD = '#5a3d24';
/** Requisiten in Spielgröße: Wolke ≈ 3,6 m breit (Modell 1,8 m), Eimer ≈ 0,9 m (Modell 0,62 m). */
const SCALE = { wolke: 2, eimer: 1.4 } as const;
/** Unterkante der schwebenden Wolke (Welt). */
const CLOUD_Y = 1.7;
/** Muster je Slot 1–4: Breite, Tiefe, Drehung des Flecks im Feld. */
const PATTERNS = [
  [0.94, 0.94, 0],
  [0.68, 0.68, Math.PI / 4],
  [0.5, 0.5, 0],
  [0.94, 0.36, 0],
] as const;

const STRIPE: readonly PropPart[] = [['box', [1, 0.1, 1], '#3d8fd6', [0, 0, 0], { alpha: 0.3 }]];

class Matschmaler extends KitMinigame<MatschLogic, MatschEvent> {
  private readonly tiles: Mesh[] = [];
  /** Zuletzt gezeigter Besitzer je Feld (nur Änderungen anfassen). */
  private shown: Owner[] = [];
  private rain: { stripe: TransformNode; cloud: TransformNode } | null = null;

  constructor() {
    super(INFO, 'matsch', MatschLogic, MatschBot);
  }

  protected async build(stage: MinigameStage, logic: MatschLogic, ctx: Sdk.MinigameContext) {
    // Etwas näher als die Vorlage: Muster und Figuren sollen gut zu erkennen sein.
    createCamera(stage, 'schraeg', MATSCH_ARENA, { zoom: 0.85 });
    await buildArena(stage, MATSCH_ARENA, { ort: 'garten' });
    // Ein Fleck, 192 Klone mit geteilter Geometrie; je Feld eine Rolle, weil Muster = Lage.
    const base = CreateBox(stage.name('fleck'), { width: 1, height: 0.06, depth: 1 }, stage.scene);
    stage.add(base, MUD).setEnabled(false);
    for (let index = 0; index < FIELDS.size; index++) {
      if (index % 20 === 0) await stage.pace();
      const tile = stage.track(markVisual(base.clone(stage.name('feld', index)), 'matsch', index));
      const { x, z } = FIELDS.center(index);
      tile.position.set(x, 0.04, z);
      tile.setEnabled(false);
      this.tiles.push(tile);
    }
    this.shown = this.tiles.map(() => 0);
    for (const player of ctx.players) {
      const key = player.slot;
      this.figures.set(key, await SlotFigure.create(stage, player, { badgeHeight: 2.4 }));
      // Matscheimer in Slot-Farbe neben der Wiese, auf Höhe der Startecke (Kulisse ohne Logik).
      const start = logic.mudder(key);
      const role = 'matscheimer';
      const x = (Math.sign(start?.x ?? 1) || 1) * (R.cols / 2 + 0.9);
      const at = { x, z: start?.z ?? 0, turn: Math.PI, scale: SCALE.eimer };
      placeProp(stage, role, { ...at, role, key, slotColor: player.color });
    }
    const cloud = { role: 'regenwolke', scale: SCALE.wolke, hidden: true };
    this.rain = {
      stripe: buildProp(stage, 'regenstreifen', STRIPE, 0, { hidden: true }),
      cloud: placeProp(stage, 'regenwolke', cloud).root,
    };
  }

  protected input(slot: Slot, input: MinigameInput, logic: MatschLogic): MatschEvent | null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    const slides = input.type === 'press' && input.button === 'a' && logic.splat(slot);
    return slides ? { type: 'slide' } : null;
  }

  protected override status(slot: Slot, logic: MatschLogic) {
    return logic.clock.time < (logic.mudder(slot)?.stunUntil ?? 0) ? 'benommen' : undefined;
  }

  protected override banner(logic: MatschLogic) {
    const warned = logic.rain.hazards.some((rain) => rain.phase === 'warn');
    return warned ? 'Regen zieht auf!' : undefined;
  }

  protected onEvent(event: MatschEvent, fx: Sdk.MinigameFx): void {
    if (event.type === 'splat') {
      const color = this.figures.get(event.slot)?.player.color;
      fx.sound('splash');
      fx.burst('splash', { x: event.x, y: 0.3, z: event.z }, color);
      fx.shake(0.12);
    } else if (event.type === 'slide') fx.sound('whoosh', { volume: 0.6 });
    else if (event.type === 'slip') fx.sound('fall', { volume: 0.7 });
    else if (event.type === 'bump') fx.sound('bump');
    else if (event.phase === 'active') {
      fx.sound('splash', { pitch: 0.6 });
      const { x, z } = event.rain.shape;
      fx.burst('splash', { x, y: 0.5, z }, '#7cc4f0');
    }
  }

  protected sync(dt: number, logic: MatschLogic, stage: MinigameStage): void {
    const now = logic.clock.time;
    for (const mudder of logic.mudders) {
      const figure = this.figures.get(mudder.slot);
      figure?.place(mudder.x, mudder.z, mudder.heading);
      figure?.show(walkerFigureState(mudder, now), dt, this.over);
    }
    for (const [index, owner] of logic.cells.entries()) {
      const tile = this.tiles[index];
      if (!tile || this.shown[index] === owner) continue;
      this.shown[index] = owner;
      tile.setEnabled(owner !== 0);
      const color = owner === 0 ? null : this.figures.get(owner)?.player.color;
      if (!color) continue;
      const [width, depth, turn] = PATTERNS[owner - 1] ?? PATTERNS[0];
      tile.scaling.set(width, 1, depth);
      tile.rotation.y = turn;
      tile.material = stage.material(mix(color, MUD, 0.2), { finish: 'matt' });
    }
    this.syncRain(logic.rain.hazards[0], now, stage);
  }

  private syncRain(rain: Hazard | undefined, now: number, stage: MinigameStage): void {
    if (!this.rain) return;
    const { stripe, cloud } = this.rain;
    stripe.setEnabled(rain !== undefined);
    cloud.setEnabled(rain !== undefined);
    if (rain?.shape.kind !== 'rect') return;
    const { x, z, halfX, halfZ } = rain.shape;
    const active = rain.phase === 'active';
    stripe.position.set(x, 0.12, z);
    stripe.scaling.set(halfX * 2, 1, halfZ * 2);
    const alpha = active ? 0.6 : Math.sin(now * 12) > 0 ? 0.42 : 0.24;
    for (const drops of stripe.getChildMeshes()) {
      drops.material = stage.material('#3d8fd6', { alpha });
    }
    // Die Wolke zieht während der Vorwarnung von außen an das Ende des Streifens heran
    // (neben der Wiese, damit sie nichts verdeckt).
    const away = 1.8 + (active ? 0 : Math.max(0, rain.activeAt - now) / R.rainWarnS) * 2;
    const across = halfX > halfZ;
    cloud.position.set(across ? -(R.cols / 2 + away) : x, CLOUD_Y, across ? z : R.rows / 2 + away);
    cloud.rotation.y = across ? Math.PI / 2 : 0;
  }
}

export const matschmaler: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Matschmaler(),
};
