/**
 * Pinguin-Kegeln (MG-025) – Ansicht: Eisbahn von vorn oben. Alle liegen auf einem Pinguin, der in
 * Fahrtrichtung zeigt. Kegel kippen in Stoßrichtung um. Nach einem Bandenstoß glüht ein goldener
 * Ring: Jetzt zählt der goldene Kegel doppelt.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, isStunned } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  SLOT_COLOR,
  SlotFigure,
  buildArena,
  buildParts,
  buildProp,
  createCamera,
  propPool,
  type MinigameStage,
  type NodePool,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { KegelBot } from './bot.ts';
import { PINGUIN_KEGELN_INFO as INFO } from './info.ts';
import {
  KegelLogic,
  PINGUIN_RULES as R,
  type KegelEvent,
  type Penguin,
  type Pin,
} from './logic.ts';

const ARENA = arenaLayout({ form: 'eckig', halfX: R.halfX, halfZ: R.halfZ });
const GOLD = '#ffc21f';
const NAVY = '#2b3a55';
const LACK = { finish: 'lack', detail: 16 } as const;
const SEAT_Y = 0.55;

/** Eisfläche mit Kratzern und Mittelkreis. */
const ICE: readonly PropPart[] = [
  ['box', [R.halfX * 2 + 0.5, 0.05, R.halfZ * 2 + 0.5], '#a9dcf5', [0, 0.03, 0], LACK],
  ['ring', [3.2, 0.08], '#ffffff', [0, 0.05, 0], { detail: 36, scale: [1, 0.3, 1] }],
  ...[-5, -3.6, 2.6, 4.4, 5.6].map((x, n): PropPart => {
    const at = [x, 0.06, ((n * 2.3) % 6) - 3];
    return ['box', [1.6, 0.02, 0.07], '#ffffff', at, { rot: [0, n * 0.9] }];
  }),
];
/** Pinguin auf dem Bauch, Schnabel nach +Z, Schal in Spielerfarbe. */
const PENGUIN: readonly PropPart[] = [
  ['ball', [0.95, 0.62, 1.5], NAVY, [0, 0.33, 0], LACK],
  ['ball', [0.85, 0.5, 1.35], '#ffffff', [0, 0.22, 0.05], LACK],
  ['ball', [0.62], NAVY, [0, 0.55, 0.82], LACK],
  ['cyl', [0, 0.24, 0.36], '#ff8a1f', [0, 0.52, 1.24], { ...LACK, rot: [Math.PI / 2] }],
  ['ball', [0.5, 0.14, 0.12], '#ffffff', [0, 0.68, 1.06], LACK],
  ['ring', [0.62, 0.2], SLOT_COLOR, [0, 0.48, 0.6], { detail: 18, rot: [1.2] }],
  ['box', [0.7, 0.08, 0.34], NAVY, [-0.6, 0.3, 0.1], { rot: [0, 0.5, 0.2] }],
  ['box', [0.7, 0.08, 0.34], NAVY, [0.6, 0.3, 0.1], { rot: [0, -0.5, -0.2] }],
];
const pin = (body: string, band: string, glow: number): readonly PropPart[] => [
  ['cyl', [0.3, 0.46, 0.8], body, [0, 0.4, 0], { ...LACK, emissive: glow }],
  ['ball', [0.38], body, [0, 0.98, 0], { ...LACK, emissive: glow }],
  ['ring', [0.36, 0.1], band, [0, 0.72, 0], { detail: 14 }],
];
const GLOW: readonly PropPart[] = [
  ['ring', [1.7, 0.12], GOLD, [0, 0.14, 0], { emissive: 1, detail: 28 }],
];

class PinguinKegeln extends KitMinigame<KegelLogic, KegelEvent> {
  private pools: Record<'plain' | 'gold', NodePool<TransformNode>> | null = null;
  private readonly rides = new Map<Slot, Record<'penguin' | 'glow', TransformNode>>();

  constructor() {
    super(INFO, 'pinguin', KegelLogic, KegelBot);
  }

  protected async build(stage: MinigameStage, _logic: KegelLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', ARENA, {
      position: { x: 0, y: 12.2, z: -9.6 },
      target: { x: 0, y: 0, z: -0.3 },
    });
    await buildArena(stage, ARENA, { ort: 'teich', kulisse: true });
    buildParts(stage, stage.node('eisbahn'), ICE, 'eisbahn', 0);
    await stage.pace();
    this.pools = {
      plain: await propPool(stage, 'kegel', pin('#ffffff', '#e0233d', 0.1), 9),
      gold: await propPool(stage, 'goldkegel', pin(GOLD, '#ffffff', 0.5), 1),
    };
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      this.rides.set(slot, {
        penguin: buildProp(stage, 'pinguin', PENGUIN, slot, { slotColor }),
        glow: buildProp(stage, 'bandenring', GLOW, slot, { hidden: true }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player, { badgeHeight: 2.1 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: KegelLogic): null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    return null;
  }

  protected override status(slot: Slot, logic: KegelLogic) {
    const who = logic.penguin(slot);
    return who && logic.isDouble(who) ? 'Gold zählt ×2!' : undefined;
  }

  protected override banner(logic: KegelLogic) {
    return logic.clock.finale ? 'Letzte Rutschpartie!' : undefined;
  }

  protected onEvent(event: KegelEvent, fx: Sdk.MinigameFx): void {
    switch (event.type) {
      case 'finale': {
        fx.sound('buzz');
        return;
      }
      case 'rack': {
        fx.sound('pop', { volume: 0.4 });
        return;
      }
      case 'strike': {
        fx.sound('cheer', { volume: 0.5 });
        return;
      }
      case 'bank': {
        const { x, z } = event.who;
        fx.sound('bump', { volume: 0.35, pitch: 1.4 });
        fx.burst('sparkle', { x, y: 0.4, z }, GOLD);
        return;
      }
      case 'pin': {
        const { x, z, gold, double } = event.pin;
        fx.sound(gold ? 'score' : 'tick', { pitch: double ? 1.4 : 1 });
        fx.burst(gold ? 'stars' : 'impact', { x, y: 0.6, z }, gold ? GOLD : '#ffffff');
        return;
      }
      case 'pin-gone': {
        this.pools?.[event.pin.gold ? 'gold' : 'plain'].release(event.pin.id);
        return;
      }
      case 'ram': {
        const { x, z } = event.who;
        fx.sound('hit');
        fx.burst('impact', { x, y: 0.8, z });
        fx.shake(0.3);
      }
    }
  }

  protected sync(dt: number, logic: KegelLogic): void {
    const now = logic.clock.time;
    for (const one of logic.pins) this.syncPin(one, now);
    for (const who of logic.penguins) this.syncPenguin(who, logic, now, dt);
  }

  private syncPin({ id, gold, x, z, vx, vz, downAt }: Pin, now: number): void {
    const node = this.pools?.[gold ? 'gold' : 'plain'].acquire(id);
    const fallen = downAt === null ? 0 : Math.min(1, (now - downAt) / 0.18);
    const left = downAt === null ? 1 : Math.min(1, (downAt + R.clearS - now) / 0.2);
    node?.position.set(x, 0.06 + fallen * 0.2, z);
    if (Math.hypot(vx, vz) > 0.1 && node) node.rotation.y = Math.atan2(vx, vz);
    if (node) node.rotation.x = (fallen * Math.PI) / 2;
    node?.scaling.setAll(Math.max(0.05, left) * (gold ? 1.25 : 1));
  }

  private syncPenguin(who: Penguin, logic: KegelLogic, now: number, dt: number): void {
    const dizzy = isStunned(who, now) && !this.over;
    const turn = dizzy ? who.heading + (who.stunUntil - now) * 12 : who.heading;
    const figure = this.figures.get(who.slot);
    figure?.place(who.x - Math.sin(turn) * 0.2, who.z - Math.cos(turn) * 0.2, turn, SEAT_Y);
    figure?.show({ stunned: dizzy, moving: false }, dt, this.over);
    const ride = this.rides.get(who.slot);
    ride?.penguin.position.set(who.x, 0.05, who.z);
    ride?.penguin.rotation.set(0, turn, Math.sin(now * 9 + who.slot) * 0.06);
    ride?.glow.position.set(who.x, 0, who.z);
    ride?.glow.setEnabled(logic.isDouble(who) && !this.over);
  }
}

export const pinguinKegeln: Sdk.MinigameModule = {
  info: INFO,
  create: () => new PinguinKegeln(),
};
