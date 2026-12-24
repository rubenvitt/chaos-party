/**
 * Zwölf-Uhr-Stopp (MG-037) – Ansicht: von oben auf eine große Uhr, die auf dem Dachboden liegt.
 * Vier Zeiger in Spielerfarbe, je eine Länge, darüber drei Lampen für den Wert der Umdrehung. Die
 * Figuren stehen an den Ecken und schauen zu.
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
import { UhrBot } from './bot.ts';
import { ZWOELF_UHR_STOPP_INFO as INFO } from './info.ts';
import { UHR_RULES as R, UhrLogic, type UhrEvent, type Hand } from './logic.ts';

const ATTIC = arenaLayout({ form: 'rund', radius: 4.8 });
const GOLD = '#ffc21f';
const DARK = '#3a2415';
const MATT = { finish: 'matt', detail: 48 } as const;
const LACK = { finish: 'lack', detail: 16 } as const;

const FACE: readonly PropPart[] = [
  ['cyl', [9.4, 9.4, 0.24], GOLD, [0, 0.1, 0], { ...LACK, detail: 48 }],
  ['cyl', [8.8, 8.8, 0.1], '#fffaf0', [0, 0.2, 0], MATT],
  ...Array.from({ length: 12 }, (_, n): PropPart => {
    const a = (n / 12) * Math.PI * 2;
    const big = n % 3 === 0;
    const at = [Math.sin(a) * 3.95, 0.27, Math.cos(a) * 3.95];
    return ['box', big ? [0.26, 0.05, 0.62] : [0.14, 0.05, 0.36], DARK, at, { rot: [0, a, 0] }];
  }),
  // Die Zwölf: goldenes Feld mit dem Fenster, in dem es Punkte gibt.
  ['box', [0.9, 0.04, 1.5], GOLD, [0, 0.26, 3.45], { ...LACK, emissive: 0.6 }],
  ['box', [0.1, 0.06, 1.5], '#e0233d', [0, 0.28, 3.45], { ...LACK, emissive: 0.5 }],
  // Gong über der Zwölf.
  ['cyl', [1.7, 1.7, 0.16], '#e8a020', [0, 0.35, 5.1], { finish: 'metall', detail: 32 }],
  ['cyl', [0.5, 0.5, 0.2], '#b9772a', [0, 0.42, 5.1], { finish: 'metall', detail: 20 }],
];
/** Zeiger der Länge 1 entlang +Z (wird auf seine Länge gestreckt). */
const HAND: readonly PropPart[] = [
  ['box', [0.2, 0.1, 1.06], DARK, [0, 0, 0.48], LACK],
  ['box', [0.13, 0.14, 1], SLOT_COLOR, [0, 0.02, 0.5], { ...LACK, emissive: 0.35 }],
];
/** Spitze mit eigenem Knoten, damit das Strecken sie nicht verzerrt. */
const TIP: readonly PropPart[] = [
  ['cyl', [0.66, 0.66, 0.16], DARK, [0, 0, 0], { ...LACK, detail: 24 }],
  ['cyl', [0.52, 0.52, 0.22], SLOT_COLOR, [0, 0, 0], { ...LACK, emissive: 0.45, detail: 24 }],
];
const lamp = (color: string): readonly PropPart[] => [
  ['cyl', [0.56, 0.56, 0.14], color, [0, 0, 0], { ...LACK, emissive: 0.9 }],
];
const LAMP_COLORS = ['#58b947', '#ffd43b', '#ff5a4a'];
/** Plätze rund um die Uhr, je Person einer; links oben liegt die Punktetafel. */
const CORNERS = [
  [-6.4, -0.6],
  [6.4, 1.8],
  [-5.8, -3.8],
  [6.4, -2],
] as const;

class ZwoelfUhrStopp extends KitMinigame<UhrLogic, UhrEvent> {
  private readonly hands = new Map<Slot, { hand: TransformNode; tip: TransformNode }>();
  /** Je Person drei Lampen: Welche Umdrehung läuft? */
  private readonly lamps = new Map<Slot, TransformNode[]>();

  constructor() {
    super(INFO, 'uhr', UhrLogic, UhrBot);
  }

  protected async build(stage: MinigameStage, _logic: UhrLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'draufsicht', ATTIC, { zoom: 1 });
    await buildArena(stage, ATTIC, { ort: 'dachboden', kulisse: true });
    buildParts(stage, stage.node('uhr'), FACE, 'uhr', 0);
    await stage.pace();
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const [x, z] = CORNERS[index] ?? [0, 0];
      this.hands.set(slot, {
        hand: buildProp(stage, 'uhrzeiger', HAND, slot, { slotColor }),
        tip: buildProp(stage, 'zeigerspitze', TIP, slot, { slotColor }),
      });
      this.lamps.set(
        slot,
        LAMP_COLORS.map((color, n) => {
          const at = { x: x + (n - 1) * 0.62, y: 0.1, z: z - 1.1 };
          return buildProp(stage, 'rundenlampe', lamp(color), `${String(slot)}-${String(n)}`, at);
        }),
      );
      this.figures.set(slot, await SlotFigure.create(stage, player, { ringRadius: 0.6 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: UhrLogic): UhrEvent | null {
    return input.type === 'press' && input.button === 'a' ? logic.stop(slot) : null;
  }

  protected override status(slot: Slot, logic: UhrLogic) {
    const hand = logic.hand(slot);
    if (hand && hand.stopped !== null) return `+${String(hand.gained)}`;
    return `bis zu ${String(R.worth[this.lapOf(hand, logic)] ?? 0)}`;
  }

  /** Umdrehung, deren Zwölf als Nächstes kommt (0–2). */
  private lapOf(hand: Hand | undefined, logic: UhrLogic): number {
    const next = hand?.passes.findIndex((pass) => logic.clock.time < pass + 0.1) ?? 0;
    return next < 0 ? 2 : next;
  }

  protected onEvent(event: UhrEvent, fx: Sdk.MinigameFx, logic: UhrLogic): void {
    switch (event.type) {
      case 'round': {
        fx.sound('go', { volume: 0.4 });
        return;
      }
      case 'twelve': {
        fx.sound('tick', { volume: 0.35, pitch: 0.8 + event.lap * 0.3 });
        return;
      }
      case 'stop': {
        const at = this.hands.get(event.slot)?.tip.position;
        const spot = { x: at?.x ?? 0, y: 0.7, z: at?.z ?? 0 };
        if (event.gong) {
          fx.sound('coin', { pitch: 0.6 });
          fx.burst('stars', spot, GOLD);
          fx.shake(0.15);
        } else {
          fx.sound(event.points > 0 ? 'pop' : 'hit', { volume: 0.5 });
          if (event.points > 0) fx.burst('sparkle', spot);
        }
        return;
      }
      case 'asleep': {
        fx.sound('buzz', { volume: 0.4, pitch: 0.6 });
        const [x, z] = CORNERS[logic.slots.indexOf(event.slot)] ?? [0, 0];
        fx.burst('smoke', { x, y: 1.8, z });
      }
    }
  }

  protected sync(dt: number, logic: UhrLogic): void {
    const ready = logic.clock.time < logic.startAt;
    for (const [index, hand] of logic.hands.entries()) {
      const angle = (logic.shown(hand) * Math.PI) / 180;
      const length = 2.05 + index * 0.52;
      const node = this.hands.get(hand.slot);
      const y = 0.68 - index * 0.1;
      node?.hand.position.set(0, y, 0);
      node?.hand.scaling.set(1, 1, length);
      if (node) node.hand.rotation.y = angle;
      node?.tip.position.set(Math.sin(angle) * length, y, Math.cos(angle) * length);
      const lap = hand.stopped === null ? this.lapOf(hand, logic) : hand.lap;
      for (const [n, light] of (this.lamps.get(hand.slot) ?? []).entries()) {
        light.setEnabled(n <= lap && !this.over);
        light.scaling.setAll(n === lap && !ready ? 1.35 : 0.8);
      }
      const [x, z] = CORNERS[index] ?? [0, 0];
      const figure = this.figures.get(hand.slot);
      const cheer = hand.stopped !== null && hand.gained >= 7 ? 0.25 : 0;
      const hop = Math.abs(Math.sin(logic.clock.time * 9)) * cheer;
      figure?.place(x, z, Math.PI, hop);
      const flop = hand.stopped !== null && hand.gained === 0;
      figure?.show({ stunned: flop, moving: false, dashing: cheer > 0 }, dt, this.over);
    }
  }
}

export const zwoelfUhrStopp: Sdk.MinigameModule = {
  info: INFO,
  create: () => new ZwoelfUhrStopp(),
};
