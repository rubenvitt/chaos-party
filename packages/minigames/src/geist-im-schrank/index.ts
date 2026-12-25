/**
 * Geist im Schrank (MG-163) – Ansicht: Dachboden von oben, drei Schränke. Lampen werfen Kegel, vom
 * Geist sieht man meist nur den kalten Hauch.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, isMoving, isStunned } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  type MinigameStage,
  type PropPart,
  SLOT_COLOR,
  SlotFigure,
  SoloMinigame,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { GhostBot } from './bot.ts';
import { GEIST_IM_SCHRANK_INFO as INFO } from './info.ts';
import { GHOST_RULES as R, GhostLogic, type GhostEvent, type Seeker } from './logic.ts';

const ATTIC = arenaLayout({ form: 'rund', radius: R.radius });
const MATT = { finish: 'matt', detail: 20 } as const;
const LACK = { finish: 'lack', detail: 20 } as const;
const BEAM = Math.tan(R.lampHalf) * R.lampR * 2;

const RUG: readonly PropPart[] = [
  ['disc', [R.radius * 2 - 0.3], '#5a4a78', [0, 0.04, 0], { ...MATT, detail: 40 }],
  ['ring', [R.radius * 1.5, 0.14], '#8a76b0', [0, 0.06, 0], { ...MATT, detail: 40 }],
];
const WARDROBE: readonly PropPart[] = [
  ['box', [1.5, 2, 0.95], '#8a5a3c', [0, 1, 0], MATT],
  ['box', [1.7, 0.16, 1.1], '#6b4428', [0, 2.05, 0], MATT],
  ['box', [0.68, 1.7, 0.08], '#b98c5a', [-0.36, 1, 0.5], MATT],
  ['box', [0.68, 1.7, 0.08], '#b98c5a', [0.36, 1, 0.5], MATT],
  ['ball', [0.14], '#ffd43b', [-0.08, 1, 0.58], LACK],
  ['ball', [0.14], '#ffd43b', [0.08, 1, 0.58], LACK],
];
/** Lichtkegel nach +z, flach über dem Boden. */
const LIGHT: readonly PropPart[] = [
  [
    'cyl',
    [BEAM, 0, R.lampR],
    '#ffe97a',
    [0, 0.5, R.lampR / 2],
    { rot: [Math.PI / 2], scale: [1, 1, 0.12], alpha: 0.42, emissive: 0.9, detail: 24 },
  ],
];
const LAMP: readonly PropPart[] = [
  ['cyl', [0.34, 0.2, 0.5], SLOT_COLOR, [0.42, 0.85, 0.5], { ...LACK, rot: [Math.PI / 2] }],
];
/** Laken mit Augen: groß genug, dass die Figur darunter steckt. */
const SHEET: readonly PropPart[] = [
  ['ball', [1.3, 1.5, 1.3], '#f4f6ff', [0, 1.35, 0], { ...MATT, alpha: 0.6, emissive: 0.5 }],
  ['cyl', [1.25, 1.9, 1.3], '#f4f6ff', [0, 0.72, 0], { ...MATT, alpha: 0.6, emissive: 0.5 }],
  ['ball', [0.2, 0.3, 0.12], '#2b2b3a', [-0.24, 1.55, 0.6], LACK],
  ['ball', [0.2, 0.3, 0.12], '#2b2b3a', [0.24, 1.55, 0.6], LACK],
];
const PUFF: readonly PropPart[] = [0, 1, 2, 3, 4].map((n): PropPart => {
  const angle = (n / 5) * Math.PI * 2;
  const at = [Math.cos(angle) * 0.4, 0.4 + (n % 2) * 0.2, Math.sin(angle) * 0.4];
  return ['ball', [0.6 - n * 0.05], '#a9e4ff', at, { alpha: 0.75, emissive: 0.7, detail: 12 }];
});
const FLASH: readonly PropPart[] = [
  ['disc', [R.flashR * 2], '#ffffff', [0, 0.1, 0], { emissive: 1, alpha: 0.6, detail: 32 }],
];

type Gear = Record<'light' | 'lamp' | 'flash', TransformNode>;

class GeistImSchrank extends SoloMinigame<GhostLogic, GhostEvent> {
  private readonly gear = new Map<Slot, Gear>();
  private sheet: TransformNode | null = null;
  private puff: TransformNode | null = null;

  constructor() {
    super(INFO, 'geist', GhostLogic, GhostBot);
  }

  protected async build(stage: MinigameStage, logic: GhostLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'draufsicht', ATTIC, { zoom: 0.92 });
    await buildArena(stage, ATTIC, { ort: 'dachboden', kulisse: true });
    buildProp(stage, 'teppich', RUG, 0);
    for (const [n, { x, z }] of R.wardrobes.entries()) {
      const turn = Math.atan2(-x, -z);
      buildProp(stage, 'schrank', WARDROBE, n, { x, z, turn, compact: true });
    }
    this.puff = buildProp(stage, 'hauch', PUFF, 0, { hidden: true, compact: true });
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      await stage.pace();
      if (logic.isSolo(slot)) {
        this.sheet = buildProp(stage, 'laken', SHEET, slot);
      } else {
        this.gear.set(slot, {
          light: buildProp(stage, 'lichtkegel', LIGHT, slot),
          lamp: buildProp(stage, 'taschenlampe', LAMP, slot, { slotColor }),
          flash: buildProp(stage, 'blitzlicht', FLASH, slot, { hidden: true }),
        });
      }
      this.figures.set(slot, await SlotFigure.create(stage, player, { ringRadius: 0.5 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: GhostLogic) {
    if (input.type === 'move') return logic.setStick(slot, input.x, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.press(slot) : null;
  }

  protected override status(slot: Slot, logic: GhostLogic) {
    const now = logic.clock.time;
    const who = logic.seeker(slot);
    if (who) {
      if (isStunned(who, now)) return 'erschrocken!';
      return now >= who.flashReadyAt ? 'Blitz bereit' : undefined;
    }
    if (logic.isAway) return 'im Schrank';
    return logic.ghost.lit ? 'steht im Licht!' : undefined;
  }

  protected onEvent(event: GhostEvent, fx: Sdk.MinigameFx): void {
    switch (event.type) {
      case 'puff': {
        fx.sound('tick', { volume: 0.2, pitch: 0.5 });
        return;
      }
      case 'boo': {
        fx.sound('buzz', { pitch: 0.7 });
        fx.burst('smoke', { x: event.at.x, y: 1, z: event.at.z }, '#a9e4ff');
        return;
      }
      case 'back': {
        fx.sound('pop', { pitch: 0.5 });
        fx.burst('dust', { x: event.at.x, y: 0.6, z: event.at.z });
        return;
      }
      case 'scared': {
        fx.sound('hit', { pitch: 1.3 });
        fx.burst('stars', { x: event.who.x, y: 1.4, z: event.who.z });
        fx.shake(0.12);
        return;
      }
      case 'flash': {
        fx.sound('pop', { pitch: 1.8 });
        return;
      }
      case 'caught': {
        fx.sound('score');
        fx.burst('confetti', { x: event.at.x, y: 1, z: event.at.z }, '#ffe97a');
      }
    }
  }

  protected sync(dt: number, logic: GhostLogic): void {
    const { ghost, trail } = logic;
    const now = logic.clock.time;
    const shown = logic.isVisible || this.over;
    const heading = this.over ? Math.PI : ghost.heading;
    const float = this.over ? 0 : 0.15 + Math.sin(now * 5) * 0.08;
    const figure = this.figures.get(logic.solo);
    figure?.place(ghost.x, ghost.z, heading, float);
    figure?.show({ stunned: false, moving: isMoving(ghost) }, dt, this.over);
    for (const node of [figure?.root, figure?.badge, figure?.ring]) node?.setEnabled(shown);
    this.sheet?.setEnabled(shown && !this.over);
    this.sheet?.position.set(ghost.x, float, ghost.z);
    if (this.sheet) this.sheet.rotation.y = heading;
    const age = now - trail.at;
    const fresh = age < 0.9 && !logic.isAway && !this.over;
    this.puff?.setEnabled(fresh);
    this.puff?.position.set(trail.x, age * 0.8, trail.z);
    this.puff?.scaling.setAll(Math.max(0.2, 1.1 - age));
    for (const who of logic.seekers) this.syncSeeker(who, dt, logic);
  }

  private syncSeeker(who: Seeker, dt: number, logic: GhostLogic): void {
    const gear = this.gear.get(who.slot);
    const { x, z } = who;
    const now = logic.clock.time;
    const heading = this.over ? Math.PI : who.heading;
    const figure = this.figures.get(who.slot);
    figure?.place(x, z, heading);
    figure?.show({ stunned: isStunned(who, now), moving: isMoving(who) }, dt, this.over);
    if (!gear) return;
    for (const node of Object.values(gear)) {
      node.position.set(x, 0, z);
      node.rotation.y = heading;
    }
    gear.light.setEnabled(logic.lampOn(who) && !this.over);
    // Gleich nach dem Blitz ist die Lampe aus: so lange leuchtet der Boden nach.
    gear.flash.setEnabled(!this.over && who.darkUntil - now > R.darkS - 0.18);
  }
}

export const geistImSchrank: Sdk.MinigameModule = {
  info: INFO,
  create: () => new GeistImSchrank(),
};
