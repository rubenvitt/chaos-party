/**
 * Gerade Linie (MG-148) – Ansicht: vier Bleche von oben. Die Spur ist ein helles Band aus Stücken, die
 * mit ihr zittern; wo der Spritzbeutel war, liegen Tupfer in Slot-Farbe. Fertige Bleche leuchten kurz
 * auf, Kleckse bleiben bis zum nächsten Blech liegen.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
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
import { LinieBot } from './bot.ts';
import { GERADE_LINIE_INFO as INFO } from './info.ts';
import { LINIE_RULES as R, LinieLogic, type LinieEvent, type Pen } from './logic.ts';

const KITCHEN = arenaLayout({ form: 'eigenbereiche', zoneHalf: 2.45, gap: 0.6 });
const LACK = { finish: 'lack', detail: 14 } as const;
const MATT = { finish: 'matt', detail: 12 } as const;
/** Oberseite des Kuchens. */
const TOP = 0.34;

const TRAY: readonly PropPart[] = [
  ['box', [4.7, 0.16, 4.7], '#868e96', [0, 0.1, 0], { finish: 'metall' }],
  ['box', [4.4, 0.2, 4.4], '#5c3a1e', [0, 0.22, 0], MATT],
];
const BAND: readonly PropPart[] = [['box', [1, 0.05, 1], '#ffe8cc', [0, 0, 0], MATT]];
const ICING: readonly PropPart[] = [
  ['ball', [0.5, 0.36, 0.5], SLOT_COLOR, [0, 0.05, 0], { finish: 'lack', detail: 8 }],
];
const BLOT: readonly PropPart[] = [
  ['ball', [0.62, 0.14, 0.52], '#ffffff', [0, 0.02, 0], LACK],
  ['ball', [0.24, 0.1, 0.24], '#ffffff', [0.34, 0.02, 0.18], LACK],
];
/** Spritzbeutel, die Tülle steht im Ursprung. */
const BAG: readonly PropPart[] = [
  ['cyl', [0.22, 0.04, 0.36], '#ced4da', [0, 0.18, 0], { ...LACK, finish: 'metall' }],
  ['cyl', [0.72, 0.22, 0.9], SLOT_COLOR, [0, 0.8, 0], LACK],
  ['ball', [0.72, 0.4, 0.72], '#ffffff', [0, 1.25, 0], LACK],
];
const START: readonly PropPart[] = [
  ['ring', [0.72, 0.1], '#40c057', [0, 0.06, 0], { ...LACK, emissive: 0.6, detail: 20 }],
];

interface Tray {
  readonly x: number;
  readonly z: number;
  readonly root: TransformNode;
  readonly bands: readonly TransformNode[];
  readonly dots: readonly TransformNode[];
  readonly blots: readonly TransformNode[];
  readonly bag: TransformNode;
  readonly next: TransformNode;
}

class GeradeLinie extends KitMinigame<LinieLogic, LinieEvent> {
  private readonly trays = new Map<Slot, Tray>();

  constructor() {
    super(INFO, 'linie', LinieLogic, LinieBot);
  }

  protected async build(stage: MinigameStage, _logic: LinieLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'draufsicht', KITCHEN, { zoom: 0.86 });
    await buildArena(stage, KITCHEN, { ort: 'kueche', players: ctx.players, kulisse: true });
    for (const [index, player] of ctx.players.entries()) {
      const { color: slotColor, slot } = player;
      const { x, z } = KITCHEN.zones[index] ?? { x: 0, z: 0 };
      const many = (role: string, parts: readonly PropPart[], count: number) =>
        Array.from({ length: count }, (_, n) =>
          buildProp(stage, role, parts, `${String(slot)}-${String(n)}`, {
            slotColor,
            hidden: true,
          }),
        );
      await stage.pace();
      this.trays.set(slot, {
        x,
        z,
        root: buildProp(stage, 'blech', TRAY, slot, { x, z }),
        bands: many('spur', BAND, R.dots - 1),
        dots: many('zuckerguss', ICING, R.dots),
        blots: many('klecks', BLOT, 3),
        bag: buildProp(stage, 'spritzbeutel', BAG, slot, { slotColor }),
        next: buildProp(stage, 'naechster', START, slot),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: LinieLogic): null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    return null;
  }

  protected override status(slot: Slot, logic: LinieLogic) {
    const pen = logic.pen(slot);
    if (!pen) return undefined;
    if (logic.clock.time < pen.stuckUntil) return 'klebt fest!';
    return pen.sheet > 0 ? `Blech ${String(pen.sheet + 1)}` : undefined;
  }

  protected override banner({ clock }: LinieLogic) {
    return clock.finale ? 'Endspurt, alles zählt doppelt!' : undefined;
  }

  protected onEvent({ pen, type }: LinieEvent, fx: Sdk.MinigameFx): void {
    const tray = this.trays.get(pen.slot);
    const at = { x: (tray?.x ?? 0) + pen.x, y: TOP + 0.4, z: (tray?.z ?? 0) + pen.y };
    switch (type) {
      case 'dot':
        fx.sound('tick', { volume: 0.08, pitch: 1 + pen.done * 0.04 });
        return;
      case 'blot':
        fx.sound('splash', { volume: 0.35, pitch: 1.4 });
        fx.burst('splash', at, '#ffffff');
        return;
      case 'sheet':
        fx.sound(pen.blots === 0 ? 'coin' : 'score', { volume: 0.4 });
        fx.burst(
          pen.blots === 0 ? 'confetti' : 'sparkle',
          at,
          this.figures.get(pen.slot)?.player.color,
        );
        return;
      case 'fresh':
        fx.sound('whoosh', { volume: 0.2, pitch: 1.3 });
    }
  }

  protected sync(dt: number, logic: LinieLogic): void {
    for (const pen of logic.pens) this.syncTray(pen, logic, dt);
  }

  private syncTray(pen: Pen, logic: LinieLogic, dt: number): void {
    const tray = this.trays.get(pen.slot);
    if (!tray) return;
    const now = logic.clock.time;
    const { x: homeX, z: homeZ } = tray;
    const width = logic.widthOf(pen.sheet) * 2;
    const dots = Array.from({ length: R.dots }, (_, n) => logic.dotAt(pen.sheet, n));
    for (const [n, band] of tray.bands.entries()) {
      const [from, to] = [dots[n], dots[n + 1]];
      if (!from || !to) continue;
      const [dx, dy] = [to.x - from.x, to.y - from.y];
      band.setEnabled(true);
      band.position.set(
        homeX + from.x + dx / 2,
        TOP + 0.01 + (n % 2) * 0.012,
        homeZ + from.y + dy / 2,
      );
      band.scaling.set(width, 1, Math.hypot(dx, dy) + width * 0.45);
      band.rotation.y = Math.atan2(dx, dy);
    }
    const baked = pen.done === R.dots;
    const glow = baked
      ? 1 + Math.sin(Math.min(1, (pen.readyAt - now) / R.bakeS) * Math.PI) * 0.5
      : 1;
    for (const [n, dot] of tray.dots.entries()) {
      const at = dots[n];
      dot.setEnabled(n < pen.done);
      if (!at) continue;
      dot.position.set(homeX + at.x, TOP, homeZ + at.y);
      dot.scaling.setAll(glow * Math.min(1, 0.55 + width * 0.6));
    }
    for (const [n, blot] of tray.blots.entries()) {
      const at = pen.spills[n];
      blot.setEnabled(at !== undefined);
      if (at) blot.position.set(homeX + at.x, TOP, homeZ + at.y);
    }
    const goal = dots[pen.done];
    tray.next.setEnabled(goal !== undefined && !this.over);
    if (goal) tray.next.position.set(homeX + goal.x, TOP + 0.06, homeZ + goal.y);
    const stuck = now < pen.stuckUntil;
    tray.bag.position.set(homeX + pen.x, TOP + (baked ? 0.5 : 0.1), homeZ + pen.y);
    tray.bag.rotation.z = -0.25 + (stuck ? Math.sin(now * 40) * 0.2 : 0);
    const figure = this.figures.get(pen.slot);
    const side = Math.sign(homeX) || 1;
    figure?.place(homeX + side * 3.05, homeZ, -side * 1.2);
    figure?.show({ stunned: stuck, dashing: baked, moving: false }, dt, this.over);
  }
}

export const geradeLinie: Sdk.MinigameModule = {
  info: INFO,
  create: () => new GeradeLinie(),
};
