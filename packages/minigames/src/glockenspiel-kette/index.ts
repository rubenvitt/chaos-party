/**
 * Glockenspiel-Kette (MG-038) – Ansicht: eine lange Reihe Glocken im Spielzimmer, jede in der Farbe
 * ihrer Person. Ein Lichtfunke hüpft im Bogen darüber, die Kamera geht mit. Vor den Glocken
 * wächst die gemeinsame Kette aus goldenen Perlen.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildParts,
  buildProp,
  createCamera,
  type KitCamera,
  KitMinigame,
  type MinigameStage,
  type PropPart,
  SLOT_COLOR,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { GlockenBot } from './bot.ts';
import { GLOCKENSPIEL_KETTE_INFO as INFO } from './info.ts';
import { GLOCKEN_RULES as R, GlockenLogic, type GlockenEvent, type Stop } from './logic.ts';

const ROOM = arenaLayout({ form: 'eckig', halfX: 6.4, halfZ: 3 });
const SPACING = 1.55;
const GOLD = '#ffc21f';
const LIGHT = '#fff3b0';
/** Höhe, auf der der Funke auf einer Glocke sitzt. */
const TOP = 1.55;
/** So viele Perlen zeigt die Kette (volle Punkte). */
const BEADS = R.chain.every * R.chain.max;
const MATT = { finish: 'matt', detail: 16 } as const;
const LACK = { finish: 'lack', detail: 20 } as const;

const bench = (width: number): readonly PropPart[] => [
  ['box', [width + 0.6, 0.3, 1], '#c98b4f', [0, 0.15, -0.9], MATT],
  ['box', [width + 0.8, 0.1, 1.2], '#8a5a3c', [0, 0.04, -0.9], MATT],
  // Rinne für die Kettenperlen, vorn vor der Bank.
  ['box', [BEADS * 0.62 + 0.4, 0.14, 0.6], '#8a5a3c', [0, 0.07, -2.3], MATT],
];
/** Glocke auf ihrem Sockel, Öffnung unten. */
const BELL: readonly PropPart[] = [
  ['cyl', [0.62, 1.12, 0.72], SLOT_COLOR, [0, 0.72, 0], { ...LACK, emissive: 0.1 }],
  ['ball', [0.62, 0.5, 0.62], SLOT_COLOR, [0, 1.08, 0], { ...LACK, emissive: 0.1 }],
  ['ring', [1.1, 0.12], GOLD, [0, 0.38, 0], { finish: 'metall', detail: 24 }],
  ['ball', [0.2], GOLD, [0, 1.38, 0], { finish: 'metall', detail: 10 }],
];
const GLOW: readonly PropPart[] = [
  ['ring', [1.5, 0.12], LIGHT, [0, 0.36, 0], { emissive: 1, detail: 28 }],
  ['ring', [1.2, 0.1], LIGHT, [0, 0.95, 0], { emissive: 1, detail: 28 }],
];
const SPARK: readonly PropPart[] = [
  ['ball', [0.5], LIGHT, [0, 0, 0], { emissive: 1, detail: 14 }],
  ['ball', [0.8], GOLD, [0, 0, 0], { alpha: 0.35, emissive: 0.9, detail: 14 }],
];
const BEAD: readonly PropPart[] = [
  ['ball', [0.46], GOLD, [0, 0, 0], { ...LACK, emissive: 0.5, detail: 12 }],
];

class GlockenspielKette extends KitMinigame<GlockenLogic, GlockenEvent> {
  private view: KitCamera | null = null;
  private props: Record<'spark' | 'glow', TransformNode> | null = null;
  private bells: TransformNode[] = [];
  private beads: TransformNode[] = [];
  /** Wann welche Glocke zuletzt geläutet wurde (fürs Schwingen). */
  private readonly rungAt = new Map<number, number>();
  private readonly pressed = new Map<Slot, number>();

  constructor() {
    super(INFO, 'glocke', GlockenLogic, GlockenBot);
  }

  protected async build(stage: MinigameStage, logic: GlockenLogic, ctx: Sdk.MinigameContext) {
    this.view = createCamera(stage, 'verfolger', ROOM, { zoom: 1.12, targetY: 1.5 });
    await buildArena(stage, ROOM, { ort: 'spielzimmer', kulisse: true });
    const row = bench(logic.bells.length * SPACING);
    buildParts(stage, stage.node('bank'), row, 'bank', 0);
    await stage.pace();
    const colors = new Map(ctx.players.map((player) => [player.slot, player.color]));
    this.bells = logic.bells.map((owner, index) => {
      const at = { x: this.bellX(index, logic), y: 0.25, z: -0.9 };
      return buildProp(stage, 'glocke', BELL, index, {
        ...at,
        slotColor: colors.get(owner) ?? GOLD,
      });
    });
    await stage.pace();
    this.beads = Array.from({ length: BEADS }, (_, n) => {
      const at = { x: (n - (BEADS - 1) / 2) * 0.62, y: 0.34, z: -2.3 };
      return buildProp(stage, 'kettenperle', BEAD, n, { ...at, hidden: true });
    });
    this.props = {
      spark: buildProp(stage, 'funke', SPARK, 0),
      glow: buildProp(stage, 'glockenlicht', GLOW, 0, { hidden: true }),
    };
    for (const player of ctx.players) {
      this.figures.set(player.slot, await SlotFigure.create(stage, player, { ringRadius: 0.5 }));
    }
  }

  private bellX(index: number, logic: GlockenLogic): number {
    return (index - (logic.bells.length - 1) / 2) * SPACING;
  }

  protected input(slot: Slot, input: MinigameInput, logic: GlockenLogic): GlockenEvent | null {
    if (input.type !== 'press' || input.button !== 'a') return null;
    const [first, ...rest] = logic.ring(slot);
    if (first) this.pressed.set(slot, logic.clock.time);
    // Falsch geläutet reißt auch die Kette: zweites Ereignis gleich hinterher.
    const fx = this.ctx?.fx;
    if (fx) for (const event of rest) this.onEvent(event, fx, logic);
    return first ?? null;
  }

  protected override status(slot: Slot, logic: GlockenLogic) {
    return logic.locked(slot) ? 'verläutet' : undefined;
  }

  protected override banner(logic: GlockenLogic) {
    const bonus = Math.min(R.chain.max, Math.floor(logic.chain / R.chain.every));
    return bonus > 0 ? `Kette ${String(logic.chain)}: +${String(bonus)} je Treffer` : undefined;
  }

  protected onEvent(event: GlockenEvent, fx: Sdk.MinigameFx, logic: GlockenLogic): void {
    switch (event.type) {
      case 'land': {
        fx.sound('tick', { volume: 0.25 });
        return;
      }
      case 'ring': {
        const { bell } = event.stop;
        this.rungAt.set(bell, logic.clock.time);
        // Jede Glocke hat ihren Ton: Aus der Kette wird eine Melodie.
        const pitch = 0.75 + (bell / logic.bells.length) * 0.9;
        fx.sound('coin', { volume: event.grade === 'perfect' ? 0.7 : 0.45, pitch });
        const at = { x: this.bellX(bell, logic), y: TOP + 0.2, z: -0.9 };
        if (event.grade === 'perfect') fx.burst('sparkle', at, GOLD);
        return;
      }
      case 'break': {
        if (event.length < R.chain.every) return;
        fx.sound('fall', { volume: 0.5 });
        fx.burst('impact', { x: 0, y: 0.6, z: -2.3 }, GOLD);
        return;
      }
      case 'wrong':
        fx.sound('hit', { volume: 0.4, pitch: 0.7 });
    }
  }

  protected sync(dt: number, logic: GlockenLogic): void {
    const now = logic.clock.time;
    for (const [index, node] of this.bells.entries()) {
      const age = now - (this.rungAt.get(index) ?? -9);
      node.rotation.z = age < 0.8 ? Math.sin(age * 22) * 0.24 * (1 - age / 0.8) : 0;
    }
    for (const [index, bead] of this.beads.entries()) bead.setEnabled(index < logic.chain);
    const x = this.syncSpark(logic, now);
    // Ein Punkt am Funken, einer in der Mitte: Die Kamera geht mit, ohne die Reihe zu verlieren.
    this.view?.follow(
      [
        { x: x * 0.6, z: -0.2 },
        { x: 0, z: -0.2 },
      ],
      dt,
    );
    for (const [index, slot] of logic.slots.entries()) {
      const home = this.bellX(index, logic) + (logic.slots.length * SPACING) / 2;
      const figure = this.figures.get(slot);
      const push = Math.max(0, 1 - (now - (this.pressed.get(slot) ?? -9)) / 0.25);
      figure?.place(home, 0.75, Math.PI, push * 0.2);
      figure?.show({ stunned: logic.locked(slot), moving: false }, dt, this.over);
    }
  }

  /** Funke im Bogen von Glocke zu Glocke; leuchtet, wo er sitzt. Liefert seine Lage. */
  private syncSpark(logic: GlockenLogic, now: number): number {
    const { lit, next } = logic;
    const from = this.bellX(lit?.bell ?? 0, logic);
    const to = next ? this.bellX(next.bell, logic) : from;
    const start = lit?.at ?? 0;
    // Erst kurz leuchten, dann springen: Der Bogen zeigt früh, wer als Nächstes dran ist.
    const sitS = lit ? 0.1 : 0.6;
    const span = next ? next.at - start - sitS : 1;
    const share = next ? Math.max(0, Math.min(1, (now - start - sitS) / span)) : 0;
    const x = from + (to - from) * share;
    const spot = (stop: Stop) => this.bellX(stop.bell, logic);
    if (this.props) {
      const { spark, glow } = this.props;
      spark.setEnabled(!this.over);
      spark.position.set(x, 0.25 + TOP + Math.sin(share * Math.PI) * 1.1, -0.9);
      const target = next && share > 0 ? next : lit;
      glow.setEnabled(target !== null && !this.over);
      if (target) glow.position.set(spot(target), 0.25, -0.9);
      glow.scaling.setAll(target === next ? 1.35 - share * 0.35 : 1);
    }
    return x;
  }
}

export const glockenspielKette: Sdk.MinigameModule = {
  info: INFO,
  create: () => new GlockenspielKette(),
};
