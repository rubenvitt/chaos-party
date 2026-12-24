/**
 * Tierfoto (MG-049) – Ansicht: von der Seite auf einen Uferweg, in der Mitte ein großer Bilderrahmen
 * mit Mittelmarke. Je Person läuft ein Igel mit Schal und Schild in ihrer Farbe auf eigener Spur
 * durch, dazwischen watscheln Gänse. Vorn hocken die Fotografen.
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
  type NodePool,
  type PropPart,
  propPool,
  SLOT_COLOR,
  SlotFigure,
  symbolMesh,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { FotoBot } from './bot.ts';
import { TIERFOTO_INFO as INFO } from './info.ts';
import {
  FOTO_RULES as R,
  FotoLogic,
  legAt,
  positionAt,
  type Animal,
  type FotoEvent,
} from './logic.ts';

const SHORE = arenaLayout({ form: 'eckig', halfX: 7, halfZ: 3 });
/** Tiefe der Spuren (je Platz eine, Gänse ganz hinten) und des Rahmens. */
const TRACK = { first: 0.1, gap: 0.8, goose: 2.9 } as const;
const FRAME_Z = -0.8;
const DARK = '#2a2f45';
const WOOD = '#d99a3f';
const MATT = { finish: 'matt', detail: 12 } as const;
const LACK = { finish: 'lack', detail: 12 } as const;

const bar = (size: readonly number[], at: readonly number[]): PropPart => {
  return ['box', size, WOOD, at, LACK];
};
const FRAME: readonly PropPart[] = [
  ['box', [14.6, 0.05, 4.2], '#e6cf9a', [0, 0.02, 1.2], MATT],
  bar([0.24, 3.5, 0.24], [-R.frame - 0.12, 1.75, FRAME_Z]),
  bar([0.24, 3.5, 0.24], [R.frame + 0.12, 1.75, FRAME_Z]),
  bar([R.frame * 2 + 0.7, 0.26, 0.26], [0, 3.5, FRAME_Z]),
  bar([R.frame * 2 + 0.7, 0.2, 0.26], [0, 0.1, FRAME_Z]),
  // Mittelmarke oben und unten sowie als Strich auf dem Weg.
  ['cyl', [0.46, 0.02, 0.42], '#e0233d', [0, 3.16, FRAME_Z], { ...LACK, detail: 4 }],
  ['cyl', [0.02, 0.46, 0.42], '#e0233d', [0, 0.4, FRAME_Z], { ...LACK, detail: 4 }],
  ['box', [0.1, 0.03, 4], '#ffffff', [0, 0.06, 1.2], MATT],
];
/** Igel, schaut nach +X (Laufrichtung), Schal und Schild in Spielerfarbe. */
const HEDGEHOG: readonly PropPart[] = [
  ['ball', [1.15, 0.86, 0.8], '#7a5230', [-0.1, 0.62, 0], MATT],
  ...[0, 1, 2, 3, 4].map((n): PropPart => {
    const a = 0.7 + n * 0.5;
    const at = [-0.1 + Math.cos(a) * 0.5, 0.62 + Math.sin(a) * 0.42, 0];
    return ['cyl', [0.02, 0.3, 0.36], '#4a3020', at, { ...MATT, detail: 5, rot: [0, 0, a - 1.57] }];
  }),
  ['ball', [0.6, 0.5, 0.5], '#e8c79a', [0.5, 0.56, 0], MATT],
  ['ball', [0.16], '#1d1410', [0.82, 0.6, 0], LACK],
  ['ball', [0.12], '#1d1410', [0.62, 0.72, -0.2], LACK],
  ['ring', [0.62, 0.2], SLOT_COLOR, [0.28, 0.58, 0], { ...LACK, rot: [0, 0, Math.PI / 2] }],
  ['box', [0.18, 0.5, 0.1], SLOT_COLOR, [0.2, 0.4, -0.38], LACK],
  ['cyl', [0.06, 0.06, 0.6], '#ffffff', [-0.1, 1.25, 0], MATT],
];
/** Schild über dem Igel; bleibt beim Umdrehen zur Kamera gerichtet. */
const PLATE: readonly PropPart[] = [
  ['cyl', [0.74, 0.74, 0.07], '#ffffff', [0, 0, 0.05], { ...MATT, rot: [Math.PI / 2, 0, 0] }],
];
const GOOSE: readonly PropPart[] = [
  ['ball', [1.2, 0.8, 0.75], '#fbfbf4', [-0.1, 0.8, 0], MATT],
  ['cyl', [0.22, 0.28, 0.95], '#fbfbf4', [0.42, 1.35, 0], { ...MATT, rot: [0, 0, -0.15] }],
  ['ball', [0.42], '#fbfbf4', [0.52, 1.85, 0], MATT],
  ['cyl', [0.02, 0.2, 0.34], '#ff8a1f', [0.82, 1.82, 0], { ...LACK, rot: [0, 0, -Math.PI / 2] }],
  ['ball', [0.09], '#1d1410', [0.6, 1.94, -0.18], LACK],
  ['cyl', [0.09, 0.09, 0.45], '#ff8a1f', [-0.25, 0.25, 0], LACK],
  ['cyl', [0.09, 0.09, 0.45], '#ff8a1f', [0.1, 0.25, 0], LACK],
];
const CAMERA: readonly PropPart[] = [
  ['box', [0.62, 0.42, 0.3], DARK, [0, 0, 0], LACK],
  ['cyl', [0.32, 0.32, 0.28], SLOT_COLOR, [0, 0, 0.24], { ...LACK, rot: [Math.PI / 2, 0, 0] }],
  ['box', [0.16, 0.12, 0.16], '#fff6c8', [0.2, 0.27, 0], { ...LACK, emissive: 0.4 }],
];
/** Plätze der Fotografen links und rechts neben dem Rahmen. */
const SEATS = [-5.6, -3.3, 3.3, 5.6] as const;
const SEAT_Z = -2.3;

class Tierfoto extends KitMinigame<FotoLogic, FotoEvent> {
  private geese: NodePool<TransformNode> | null = null;
  private readonly models = new Map<Slot, { body: TransformNode; plate: TransformNode }>();
  private readonly cameras = new Map<Slot, TransformNode>();

  constructor() {
    super(INFO, 'foto', FotoLogic, FotoBot);
  }

  protected async build(stage: MinigameStage, _logic: FotoLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'seite', SHORE, { zoom: 0.78, targetY: 1.6 });
    await buildArena(stage, SHORE, { ort: 'teich', kulisse: true });
    buildParts(stage, stage.node('rahmen'), FRAME, 'rahmen', 0);
    this.geese = await propPool(stage, 'gans', GOOSE, 4);
    for (const player of ctx.players) {
      const { slot, color: slotColor, symbol } = player;
      await stage.pace();
      const body = buildProp(stage, 'igel', HEDGEHOG, slot, { slotColor, hidden: true });
      const plate = buildProp(stage, 'igelschild', PLATE, slot, { hidden: true });
      const mark = symbolMesh(stage.scene, stage.name('zeichen', slot), symbol, 0.25);
      stage.add(mark, slotColor, { parent: plate, emissive: 0.3 });
      if (mark.material) mark.material.backFaceCulling = false;
      this.models.set(slot, { body, plate });
      this.cameras.set(slot, buildProp(stage, 'kamera', CAMERA, slot, { slotColor }));
      this.figures.set(slot, await SlotFigure.create(stage, player, { ringRadius: 0.6 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: FotoLogic): FotoEvent | null {
    return input.type === 'press' && input.button === 'a' ? logic.shoot(slot) : null;
  }

  protected override status(slot: Slot, logic: FotoLogic) {
    const who = logic.photographer(slot);
    if (!who) return undefined;
    const { last, film } = who;
    if (last && logic.clock.time - last.at < 1.1) {
      return last.bombed ? 'Fotobomber!' : last.points > 0 ? `+${String(last.points)}` : 'nur Gras';
    }
    if (film === 0) return 'Film leer';
    return film === 1 ? 'letztes Bild' : `${String(film)} Bilder`;
  }

  protected onEvent(event: FotoEvent, fx: Sdk.MinigameFx, logic: FotoLogic): void {
    if (event.type === 'enter') {
      if (event.owner === 0) fx.sound('buzz', { volume: 0.15, pitch: 1.5 });
      return;
    }
    const at = { x: this.seat(event.slot, logic), y: 1.5, z: SEAT_Z + 0.6 };
    fx.sound('tick', { pitch: 1.5 });
    fx.burst('impact', at, '#ffffff');
    if (event.type === 'empty') {
      fx.sound('fall', { volume: 0.3 });
      return;
    }
    if (event.bombed) {
      fx.sound('bump', { volume: 0.5 });
      fx.burst('smoke', at);
    } else {
      const great = event.points >= R.best - 1;
      fx.sound(great ? 'coin' : 'pop', { volume: 0.5 });
      fx.burst(great ? 'confetti' : 'sparkle', { ...at, y: 2 });
    }
  }

  private seat(slot: Slot, logic: FotoLogic): number {
    const index = logic.slots.indexOf(slot);
    // Zu zweit und zu dritt rücken alle an den Rahmen heran.
    return SEATS[logic.slots.length <= 2 ? index + 1 : index] ?? 0;
  }

  protected sync(dt: number, logic: FotoLogic): void {
    const now = logic.clock.time;
    const geese = new Set<number>();
    for (const animal of logic.animals) {
      if (animal.owner !== 0) continue;
      geese.add(animal.id);
      const node = this.geese?.acquire(animal.id);
      if (node) this.walk(node, animal, TRACK.goose, now);
    }
    this.geese?.retain(geese);
    for (const [index, who] of logic.photographers.entries()) {
      const model = this.models.get(who.slot);
      const animal = logic.animals.find((entry) => entry.owner === who.slot);
      model?.body.setEnabled(animal !== undefined);
      model?.plate.setEnabled(animal !== undefined);
      if (model && animal) {
        this.walk(model.body, animal, TRACK.first + index * TRACK.gap, now);
        const { x, y, z } = model.body.position;
        model.plate.position.set(x, y + 1.75, z);
      }
      const x = this.seat(who.slot, logic);
      const heading = Math.atan2(-x, 3.4);
      const figure = this.figures.get(who.slot);
      figure?.place(x, SEAT_Z, heading);
      const sad = who.last?.points === 0 && now - who.last.at < 0.8;
      figure?.show({ stunned: sad, moving: false }, dt, this.over);
      const tool = this.cameras.get(who.slot);
      tool?.position.set(x + Math.sin(heading) * 0.55, 1.05, SEAT_Z + Math.cos(heading) * 0.55);
      if (tool) tool.rotation.y = heading;
    }
  }

  private walk(node: TransformNode, animal: Animal, z: number, now: number): void {
    const leg = legAt(animal, now);
    const v = leg?.v ?? 0;
    // Im Stehen behält es die Richtung, aus der es kam.
    const facing = Math.sign(v || (animal.legs[0]?.v ?? 1));
    const hop = v === 0 ? 0 : Math.abs(Math.sin(now * Math.abs(v) * 2.2)) * 0.14;
    node.position.set(positionAt(animal, now), 0.05 + hop, z);
    node.rotation.y = facing > 0 ? 0 : Math.PI;
  }
}

export const tierfoto: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Tierfoto(),
};
