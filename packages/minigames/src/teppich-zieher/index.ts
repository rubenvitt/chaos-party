/**
 * Teppich-Zieher (MG-029) – Ansicht: Dachboden mit Dielen und weniger Teppichen als Personen.
 * Zieht jemand, spannt sich ein Seil und der Teppich zittert: letzte Gelegenheit, abzuspringen.
 * Der Ring in Spielerfarbe zeigt, wem ein Teppich gerade zählt.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, walkerFigureState } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  SLOT_COLOR,
  SlotFigure,
  buildArena,
  buildParts,
  buildProp,
  createCamera,
  type MinigameStage,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { TeppichBot } from './bot.ts';
import { TEPPICH_ZIEHER_INFO as INFO } from './info.ts';
import {
  TEPPICH_RULES as R,
  TeppichLogic,
  type Rug,
  type TeppichEvent,
  type Tugger,
} from './logic.ts';

const ARENA = arenaLayout({ form: 'eckig', halfX: R.halfX + 0.3, halfZ: R.halfZ + 0.3 });
const MATT = { finish: 'matt', detail: 32 } as const;
const SIZE = R.rugRadius * 2;
/** Grund- und Musterfarbe je Teppich. */
const WEAVES = [
  ['#c8324a', '#ffd43b'],
  ['#2f7fc2', '#ffffff'],
  ['#3d9a5f', '#ffb38a'],
] as const;

const PLANKS: readonly PropPart[] = Array.from({ length: 9 }, (_, n): PropPart => {
  const z = (n - 4) * 0.92;
  return ['box', [R.halfX * 2 + 0.9, 0.03, 0.06], '#a67c4b', [0, 0.02, z], MATT];
});
const rugParts = ([base, trim]: readonly [string, string]): readonly PropPart[] => [
  ['cyl', [SIZE, SIZE, 0.08], base, [0, 0.06, 0], MATT],
  ['ring', [SIZE - 0.4, 0.12], trim, [0, 0.09, 0], { ...MATT, scale: [1, 0.4, 1] }],
  ['cyl', [0.7, 0.7, 0.03], trim, [0, 0.11, 0], { ...MATT, detail: 6 }],
  ...[-1, 1].map((side): PropPart => {
    return ['box', [0.5, 0.05, 0.9], trim, [side * (SIZE / 2 + 0.05), 0.05, 0], MATT];
  }),
];
const OWNER: readonly PropPart[] = [
  ['ring', [SIZE + 0.1, 0.13], SLOT_COLOR, [0, 0.13, 0], { emissive: 0.8, detail: 36 }],
];
/** Zugseil, 1 m lang entlang +Z. */
const ROPE: readonly PropPart[] = [
  ['box', [0.13, 0.13, 1], SLOT_COLOR, [0, 0, 0.5], { emissive: 0.4 }],
];

class TeppichZieher extends KitMinigame<TeppichLogic, TeppichEvent> {
  private rugs: readonly TransformNode[] = [];
  private readonly marks = new Map<Slot, Record<'owner' | 'rope', TransformNode>>();

  constructor() {
    super(INFO, 'teppich', TeppichLogic, TeppichBot);
  }

  protected async build(stage: MinigameStage, logic: TeppichLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', ARENA, {
      position: { x: 0, y: 11, z: -9 },
      target: { x: 0, y: 0.2, z: -0.3 },
    });
    await buildArena(stage, ARENA, { ort: 'dachboden', kulisse: true });
    buildParts(stage, stage.node('dielen'), PLANKS, 'dielen', 0);
    await stage.pace();
    this.rugs = logic.rugs.map(({ id }) =>
      buildProp(stage, 'teppich', rugParts(WEAVES[id % WEAVES.length] ?? WEAVES[0]), id),
    );
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      const mark = { slotColor, hidden: true } as const;
      this.marks.set(slot, {
        owner: buildProp(stage, 'besitzring', OWNER, slot, mark),
        rope: buildProp(stage, 'zugseil', ROPE, slot, mark),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player, { ringRadius: 0.5 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: TeppichLogic): TeppichEvent | null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    if (input.type === 'release' && input.button === 'a') logic.release(slot);
    return input.type === 'press' && input.button === 'a' ? logic.grab(slot) : null;
  }

  protected override status(slot: Slot, logic: TeppichLogic) {
    const who = logic.tugger(slot);
    if (!who) return undefined;
    if (who.pulling !== null) return 'zieht …';
    const rug = logic.rugUnder(who);
    const danger = rug && logic.tuggers.some((other) => other.pulling === rug.id);
    return danger ? 'Runter da!' : undefined;
  }

  protected override banner(logic: TeppichLogic) {
    return logic.clock.finale ? 'Jetzt zieht es schneller!' : undefined;
  }

  protected onEvent(event: TeppichEvent, fx: Sdk.MinigameFx): void {
    switch (event.type) {
      case 'finale': {
        fx.sound('buzz');
        return;
      }
      case 'grab': {
        fx.sound('tick', { pitch: 0.8 });
        return;
      }
      case 'pay': {
        fx.sound('coin', { volume: 0.12 });
        return;
      }
      case 'yank': {
        fx.sound('whoosh', { pitch: 1.2 });
        for (const { x, z } of event.fallen) {
          fx.sound('fall', { volume: 0.7 });
          fx.burst('dust', { x, y: 0.3, z });
        }
        if (event.fallen.length > 0) fx.shake(0.25);
        return;
      }
      case 'bowl': {
        const { x, z } = event.who;
        fx.sound('hit');
        fx.burst('impact', { x, y: 0.9, z });
        fx.shake(0.2);
      }
    }
  }

  protected sync(dt: number, logic: TeppichLogic): void {
    const now = logic.clock.time;
    for (const { owner } of this.marks.values()) owner.setEnabled(false);
    for (const rug of logic.rugs) this.syncRug(rug, logic, now);
    for (const who of logic.tuggers) this.syncTugger(who, logic, now, dt);
  }

  private syncRug(rug: Rug, logic: TeppichLogic, now: number): void {
    const left = Math.max(0, (rug.slideUntil - now) / R.slideS);
    const x = rug.x + (rug.from.x - rug.x) * left;
    const z = rug.z + (rug.from.z - rug.z) * left;
    const tugged = !this.over && logic.tuggers.some((who) => who.pulling === rug.id);
    const node = this.rugs[rug.id];
    node?.position.set(x + (tugged ? Math.sin(now * 38) * 0.06 : 0), left > 0 ? 0.08 : 0, z);
    if (node) node.rotation.y = tugged ? Math.sin(now * 31) * 0.07 : 0;
    const owner = this.over ? null : logic.ownerOf(rug);
    if (!owner) return;
    const ring = this.marks.get(owner.slot)?.owner;
    ring?.setEnabled(true);
    ring?.position.set(x, 0, z);
  }

  private syncTugger(who: Tugger, logic: TeppichLogic, now: number, dt: number): void {
    const figure = this.figures.get(who.slot);
    figure?.place(who.x, who.z, who.heading, logic.rugUnder(who) ? 0.1 : 0);
    figure?.show(walkerFigureState(who, now), dt, this.over);
    const rope = this.marks.get(who.slot)?.rope;
    const rug = logic.rugs.find(({ id }) => id === who.pulling);
    rope?.setEnabled(rug !== undefined && !this.over);
    if (!rug || !rope) return;
    const [dx, dz] = [rug.x - who.x, rug.z - who.z];
    const gap = Math.hypot(dx, dz);
    rope.position.set(who.x, 0.7, who.z);
    rope.rotation.set(Math.atan2(0.6, gap), Math.atan2(dx, dz), 0);
    rope.scaling.set(1, 1, Math.max(0.3, gap - 0.4));
  }
}

export const teppichZieher: Sdk.MinigameModule = {
  info: INFO,
  create: () => new TeppichZieher(),
};
