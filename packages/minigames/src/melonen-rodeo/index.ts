/**
 * Melonen-Rodeo (MG-027) – Ansicht: Gemüsegarten, die Kamera folgt dem Getümmel. Die Melonen
 * rollen wirklich in Fahrtrichtung, jeder Treffer reißt einen roten Spalt auf. Wer zu Fuß ist,
 * sucht die reifen Melonen in den Beeten am Rand.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, polar, walkerFigureState } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  SLOT_COLOR,
  SlotFigure,
  buildArena,
  buildParts,
  buildProp,
  createCamera,
  type KitCamera,
  type MinigameStage,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { RodeoBot } from './bot.ts';
import { MELONEN_RODEO_INFO as INFO } from './info.ts';
import { RODEO_RULES as R, RodeoLogic, type Rider, type RodeoEvent } from './logic.ts';

const ARENA = arenaLayout({ form: 'rund', radius: R.radius + 0.5 });
const RADIUS = R.bodyRadius;
const GREEN = '#3f9e4a';
const FLESH = '#ff4d5e';
const MATT = { finish: 'matt', detail: 14 } as const;
const LACK = { finish: 'lack', detail: 20 } as const;

/** Hecke ringsum und Grasflecken, damit man die Bewegung der Kamera sieht. */
const FIELD: readonly PropPart[] = [
  ...Array.from({ length: 18 }, (_, n): PropPart => {
    const { x, z } = polar((n / 18) * Math.PI * 2, R.radius + 0.95);
    return ['ball', [1.7, 1.1, 1.7], n % 2 ? '#4f9a3a' : '#5fae3f', [x, 0.3, z], MATT];
  }),
  ...Array.from({ length: 9 }, (_, n): PropPart => {
    const { x, z } = polar(n * 2.4, 1 + n * 0.55);
    return ['disc', [1.5], '#7cc257', [x, 0.03, z], { detail: 18 }];
  }),
];
/** Melone um ihre Mitte, damit sie rollen kann: Längsstreifen als schmale Kugeln. */
const MELON: readonly PropPart[] = [
  ['ball', [RADIUS * 2], GREEN, [], { ...LACK, detail: 24 }],
  ...[0, 1, 2].map((n): PropPart => {
    const rot = [0, (n / 3) * Math.PI];
    return ['ball', [0.26, RADIUS * 2 + 0.03, RADIUS * 2 + 0.03], '#1f6b32', [], { ...LACK, rot }];
  }),
];
/** Riss: roter Zickzack auf der Schale; `n` verteilt die Risse. */
const crack = (n: number): readonly PropPart[] =>
  [-1, 0, 1].map((k): PropPart => {
    const angle = n * 2.2 + 0.6;
    const at = [Math.sin(angle) * (RADIUS - 0.02), k * 0.24, Math.cos(angle) * (RADIUS - 0.02)];
    const rot = [0, angle, k % 2 ? 0.7 : -0.7];
    return ['box', [0.16, 0.42, 0.12], FLESH, at, { emissive: 0.5, rot }];
  });
const SADDLE: readonly PropPart[] = [
  ['ring', [0.95, 0.18], SLOT_COLOR, [0, 0, 0], { emissive: 0.3, detail: 24 }],
];
const PATCH: readonly PropPart[] = [
  ['cyl', [1.8, 2, 0.14], '#7a5230', [0, 0.07, 0], MATT],
  ['ball', [0.7, 0.3, 0.5], '#5fae3f', [-0.65, 0.2, 0.3], MATT],
  ['ball', [0.6, 0.28, 0.5], '#5fae3f', [0.65, 0.2, -0.3], MATT],
];
const RIPE: readonly PropPart[] = [
  ...MELON,
  ['ring', [1.9, 0.1], '#ffe14d', [0, -0.5, 0], { emissive: 0.9, detail: 28 }],
];
const MUSH: readonly PropPart[] = [
  ['disc', [2], FLESH, [0, 0.05, 0], { detail: 20 }],
  ['disc', [1], FLESH, [0.9, 0.05, 0.4], { detail: 14 }],
  ['box', [0.5, 0.12, 0.3], GREEN, [-0.7, 0.1, 0.4], { rot: [0.3, 0.8, 0.2] }],
  ['box', [0.4, 0.12, 0.3], GREEN, [0.4, 0.1, -0.7], { rot: [0.2, 2, 0.3] }],
];
const MUSH_S = 3;

interface Mount {
  readonly melon: TransformNode;
  readonly cracks: readonly TransformNode[];
  readonly saddle: TransformNode;
  readonly mush: TransformNode;
}

class MelonenRodeo extends KitMinigame<RodeoLogic, RodeoEvent> {
  private camera: KitCamera | null = null;
  private readonly mounts = new Map<Slot, Mount>();
  private ripe: readonly TransformNode[] = [];
  private readonly mushAt = new Map<Slot, number>();

  constructor() {
    super(INFO, 'rodeo', RodeoLogic, RodeoBot);
  }

  protected async build(stage: MinigameStage, logic: RodeoLogic, ctx: Sdk.MinigameContext) {
    this.camera = createCamera(stage, 'verfolger', ARENA, { zoom: 0.95 });
    await buildArena(stage, ARENA, { ort: 'garten', kulisse: true });
    buildParts(stage, stage.node('melonenfeld'), FIELD, 'melonenfeld', 0);
    await stage.pace();
    for (const { id, x, z } of logic.patches) buildProp(stage, 'beet', PATCH, id, { x, z });
    this.ripe = logic.patches.map(({ id, x, z }) =>
      buildProp(stage, 'reife-melone', RIPE, id, { x, y: 0.7, z }),
    );
    await stage.pace();
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      const melon = buildProp(stage, 'melone', MELON, slot);
      this.mounts.set(slot, {
        melon,
        cracks: Array.from({ length: R.cracks - 1 }, (_, n) =>
          buildProp(stage, 'riss', crack(n), `${slot}-${n}`, { parent: melon, hidden: true }),
        ),
        saddle: buildProp(stage, 'sattel', SADDLE, slot, { slotColor }),
        mush: buildProp(stage, 'melonenmatsch', MUSH, slot, { hidden: true }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player, { ringRadius: 0.5 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: RodeoLogic): RodeoEvent | null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.act(slot) : null;
  }

  protected override status(slot: Slot, logic: RodeoLogic) {
    const cracks = logic.rider(slot)?.cracks;
    if (cracks === null) return 'zu Fuß: treten!';
    return cracks ? `Risse ${cracks}/${R.cracks}` : undefined;
  }

  protected override banner(logic: RodeoLogic) {
    return logic.clock.finale ? 'Endspurt auf Melonen!' : undefined;
  }

  protected onEvent(event: RodeoEvent, fx: Sdk.MinigameFx, logic: RodeoLogic): void {
    switch (event.type) {
      case 'finale': {
        fx.sound('buzz');
        return;
      }
      case 'boost': {
        fx.sound('whoosh', { volume: 0.5 });
        fx.burst('dust', { x: event.who.x, y: 0.2, z: event.who.z });
        return;
      }
      case 'kick': {
        fx.sound('tick', { volume: 0.6 });
        return;
      }
      case 'mount': {
        fx.sound('pop');
        fx.burst('sparkle', { x: event.who.x, y: 1, z: event.who.z });
        return;
      }
      case 'bounce': {
        fx.sound('bump', { volume: 0.4 });
        return;
      }
      case 'crack': {
        fx.sound('hit', { pitch: 1.3 });
        fx.burst('impact', { x: event.who.x, y: 0.9, z: event.who.z }, FLESH);
        fx.shake(0.15);
        return;
      }
      case 'burst': {
        const { x, z, slot } = event.who;
        this.mushAt.set(slot, logic.clock.time);
        this.mounts.get(slot)?.mush.position.set(x, 0, z);
        fx.sound('splash');
        fx.burst('splash', { x, y: 0.8, z }, FLESH);
        fx.shake(0.35);
      }
    }
  }

  protected sync(dt: number, logic: RodeoLogic): void {
    const now = logic.clock.time;
    for (const [n, { ripeAt }] of logic.patches.entries()) {
      const grown = Math.max(0.15, Math.min(1, 1 - (ripeAt - now) / R.growS));
      this.ripe[n]?.scaling.setAll(grown);
    }
    for (const who of logic.riders) this.syncRider(who, now, dt);
    this.camera?.follow(logic.riders, dt);
  }

  private syncRider(who: Rider, now: number, dt: number): void {
    const riding = who.cracks !== null;
    const figure = this.figures.get(who.slot);
    figure?.place(who.x, who.z, who.heading, riding ? RADIUS * 2 - 0.02 : 0);
    const kicking = now < who.actUntil;
    const { stunned, moving } = walkerFigureState(who, now);
    figure?.show({ stunned, moving, dashing: kicking }, dt, this.over);
    const mount = this.mounts.get(who.slot);
    if (!mount) return;
    const { melon, cracks, saddle, mush } = mount;
    melon.setEnabled(riding);
    saddle.setEnabled(riding);
    melon.position.set(who.x, RADIUS, who.z);
    saddle.position.set(who.x, RADIUS * 2 - 0.14, who.z);
    melon.rotation.y = who.heading;
    if (!this.over) melon.rotation.x += (Math.hypot(who.vx, who.vz) * dt) / RADIUS;
    for (const [n, node] of cracks.entries()) node.setEnabled(riding && n < (who.cracks ?? 0));
    const left = (this.mushAt.get(who.slot) ?? -9) + MUSH_S - now;
    mush.setEnabled(left > 0);
    mush.scaling.setAll(Math.max(0.05, Math.min(1, left)));
  }
}

export const melonenRodeo: Sdk.MinigameModule = {
  info: INFO,
  create: () => new MelonenRodeo(),
};
