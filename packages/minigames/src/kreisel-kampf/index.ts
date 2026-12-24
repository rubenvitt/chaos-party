/**
 * Kreisel-Kampf (MG-060) – Ansicht: eine bunte Schüssel im Spielzimmer. Beim Aufziehen wächst die
 * Schnur als Ring um den Kreisel bis zum weißen Strich, im Kampf verraten Tempo und Wackeln den Rest.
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
import { KreiselBot } from './bot.ts';
import { KREISEL_KAMPF_INFO as INFO } from './info.ts';
import { KREISEL_RULES as R, KreiselLogic, type KreiselEvent, type Top } from './logic.ts';

const ROOM = arenaLayout({ form: 'rund', radius: 5.8 });
/** Schüssel: innen tief, außen höher. */
const deep = (r: number) => 0.28 + (r / R.bowl) ** 2 * 0.5;
const MATT = { finish: 'matt', detail: 40 } as const;
const LACK = { finish: 'lack', detail: 24 } as const;
/** Durchmesser des Schnurrings bei genau vollem Aufzug. */
const FULL = 2.2;

const BOWL: readonly PropPart[] = [
  ['cyl', [R.bowl * 2, R.bowl * 2 - 0.4, 0.26], '#4dabf7', [0, 0.13, 0], MATT],
  ['cyl', [5.4, 5.4, 0.05], '#a5d8ff', [0, 0.27, 0], MATT],
  ['cyl', [2.4, 2.4, 0.06], '#ffd43b', [0, 0.29, 0], MATT],
  ['ring', [R.bowl * 2 + 0.2, 0.5], '#ff6b6b', [0, 0.62, 0], MATT],
  ['ring', [R.bowl * 2 - 0.5, 0.2], '#ffffff', [0, 0.36, 0], MATT],
];
/** Kreisel; der Ursprung ist die Spitze. */
const TOP: readonly PropPart[] = [
  ['cyl', [1.1, 0.06, 0.6], SLOT_COLOR, [0, 0.32, 0], LACK],
  ['cyl', [1.24, 1.24, 0.2], '#ffffff', [0, 0.68, 0], LACK],
  ['cyl', [0.3, 1, 0.3], SLOT_COLOR, [0, 0.92, 0], LACK],
  ['cyl', [0.18, 0.18, 0.5], '#ffd43b', [0, 1.25, 0], LACK],
  ['box', [0.3, 0.22, 1.26], SLOT_COLOR, [0, 0.68, 0], LACK],
];
const GOAL: readonly PropPart[] = [
  ['ring', [FULL, 0.1], '#ffffff', [0, 0, 0], { ...LACK, emissive: 0.6 }],
];
const CORD: readonly PropPart[] = [
  ['ring', [FULL, 0.2], SLOT_COLOR, [0, 0, 0], { ...LACK, emissive: 0.3 }],
];

type Gear = Record<'top' | 'goal' | 'cord', TransformNode> & { spun: number };

class KreiselKampf extends KitMinigame<KreiselLogic, KreiselEvent> {
  private readonly gears = new Map<Slot, Gear>();

  constructor() {
    super(INFO, 'kreisel', KreiselLogic, KreiselBot);
  }

  protected async build(stage: MinigameStage, _logic: KreiselLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', ROOM, { zoom: 0.76, targetY: 0.9 });
    await buildArena(stage, ROOM, { ort: 'spielzimmer', kulisse: true });
    buildParts(stage, stage.node('schuessel'), BOWL, 'schuessel', 0);
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      await stage.pace();
      this.gears.set(slot, {
        top: buildProp(stage, 'kreisel', TOP, slot, { slotColor }),
        goal: buildProp(stage, 'aufziehstrich', GOAL, slot, { hidden: true }),
        cord: buildProp(stage, 'schnurring', CORD, slot, { slotColor, hidden: true }),
        spun: 0,
      });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: KreiselLogic) {
    return input.type === 'move' ? logic.move(slot, input.x, input.y) : null;
  }

  protected override status(slot: Slot, logic: KreiselLogic) {
    const top = logic.top(slot);
    if (!top) return undefined;
    if (logic.phase === 'aufziehen') {
      if (top.wound > 1.08) return 'Schnur klemmt!';
      return `Schnur ${String(Math.round(top.wound * 100))} %`;
    }
    return top.fallen ? 'umgefallen' : undefined;
  }

  protected override banner(logic: KreiselLogic) {
    const round = `Runde ${String(logic.round)}/${String(R.rounds)}`;
    if (logic.phase === 'aufziehen') return `${round}: Aufziehen!`;
    return logic.phase === 'kampf' ? `${round}: Rammen!` : undefined;
  }

  protected onEvent({ type, at: spot, power }: KreiselEvent, fx: Sdk.MinigameFx): void {
    const at = { x: spot?.x ?? 0, y: 1, z: spot?.z ?? 0 };
    switch (type) {
      case 'wind': {
        fx.sound('go', { volume: 0.5, pitch: 1.3 });
        return;
      }
      case 'fight': {
        fx.sound('go');
        return;
      }
      case 'hit': {
        fx.sound('hit', { volume: Math.min(0.8, 0.2 + (power ?? 0) * 0.07) });
        fx.burst('impact', at);
        return;
      }
      case 'fall': {
        fx.sound('fall');
        fx.burst('smoke', at);
        return;
      }
      case 'round': {
        fx.sound('cheer');
      }
    }
  }

  protected sync(dt: number, logic: KreiselLogic): void {
    for (const top of logic.tops) this.syncOne(top, logic, dt);
  }

  private syncOne(top: Top, logic: KreiselLogic, dt: number): void {
    const gear = this.gears.get(top.slot);
    const figure = this.figures.get(top.slot);
    if (!gear || !figure) return;
    const now = logic.clock.time;
    const winding = logic.phase === 'aufziehen' && !this.over;
    const y = deep(Math.hypot(top.x, top.z));
    gear.top.position.set(top.x, y, top.z);
    if (winding) gear.spun = top.crank.turns * Math.PI * 2;
    else gear.spun += top.fallen ? 0 : (4 + top.spin * 26) * dt;
    // Müde Kreisel taumeln, umgefallene liegen auf der Seite.
    const tired = winding ? 0 : Math.max(0, 0.55 - top.spin) * 0.8;
    const lean = top.fallen ? 1.25 : tired;
    gear.top.rotation.set(
      Math.sin(top.fallen ? 0 : now * 9) * lean,
      gear.spun,
      top.fallen ? lean : Math.cos(now * 9) * lean,
    );
    gear.goal.setEnabled(winding);
    gear.cord.setEnabled(winding);
    gear.goal.position.set(top.x, y + 0.15, top.z);
    gear.cord.position.set(top.x, y + 0.12, top.z);
    gear.cord.scaling.set(Math.max(0.1, top.wound), 1, Math.max(0.1, top.wound));
    // Die Figuren stehen am Rand hinter ihrem Startplatz und feuern an.
    const angle = this.seat(top.slot, logic);
    const [fx, fz] = [Math.cos(angle) * 5.25, Math.sin(angle) * 5.25];
    figure.place(fx, fz, Math.atan2(-fx, -fz));
    const stunned = top.fallen && logic.phase === 'kampf';
    figure.show({ stunned, moving: winding && Math.abs(top.crank.speed) > 0.3 }, dt, this.over);
  }

  private seat(slot: Slot, logic: KreiselLogic): number {
    const index = logic.slots.indexOf(slot);
    return ((index + logic.round) / logic.slots.length) * Math.PI * 2 + Math.PI / 4;
  }
}

export const kreiselKampf: Sdk.MinigameModule = {
  info: INFO,
  create: () => new KreiselKampf(),
};
