/**
 * Spieluhr-Tanzfläche (MG-026) – Ansicht: fast senkrecht auf die drehende Scheibe. Die Ballerina
 * dreht sich mit, der gelbe Lichtkreis ist das Rampenlicht. Stockt die Musik, glüht der Rand rot:
 * gleich ruckt es.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, fallHeight, polar, walkerFigureState } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  SLOT_COLOR,
  SlotFigure,
  buildArena,
  buildProp,
  createCamera,
  type MinigameStage,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { UhrBot } from './bot.ts';
import { SPIELUHR_TANZFLAECHE_INFO as INFO } from './info.ts';
import { UHR_RULES as R, UhrLogic, type Dancer, type UhrEvent } from './logic.ts';

const FLOOR = 0.8;
const ARENA = arenaLayout({ form: 'insel', radius: R.radius, height: FLOOR });
const LIGHT = '#ffe14d';
const LACK = { finish: 'lack', detail: 20 } as const;

/** Scheibe mit Strahlen in zwei Tönen und Noten-Nägeln wie bei einer Spielwalze. */
const DISC: readonly PropPart[] = [
  [
    'cyl',
    [R.radius * 2 - 0.1, R.radius * 2 - 0.1, 0.06],
    '#8d6bd1',
    [0, 0.04, 0],
    { ...LACK, detail: 48 },
  ],
  ...Array.from({ length: 8 }, (_, n): PropPart => {
    const angle = (n / 8) * Math.PI * 2;
    const { x, z } = polar(angle, 2.8);
    const hue = n % 2 ? '#f7b6d8' : '#fff0c9';
    return ['box', [3.6, 0.03, 0.85], hue, [x, 0.09, z], { ...LACK, rot: [0, -angle] }];
  }),
];
/** Tänzerin auf dem Sockel in der Mitte. */
const BALLERINA: readonly PropPart[] = [
  ['cyl', [1, 1.3, 0.3], '#d9a441', [0, 0.2, 0], { ...LACK, finish: 'metall' }],
  ['cyl', [0.12, 0.12, 0.9], '#ffe3cf', [0, 0.75, 0], LACK],
  ['cyl', [0.3, 1.3, 0.28], '#ff7fb0', [0, 1.2, 0], LACK],
  ['cyl', [0.36, 0.28, 0.5], '#ff7fb0', [0, 1.55, 0], LACK],
  ['ball', [0.42], '#ffe3cf', [0, 2, 0], LACK],
  ['ball', [0.24], '#7a4a26', [0, 2.26, -0.04], LACK],
  ['box', [1.3, 0.1, 0.1], '#ffe3cf', [0, 1.75, 0], { rot: [0, 0, 0.5] }],
];
const SPOTLIGHT: readonly PropPart[] = [
  ['disc', [R.lightRadius * 2], LIGHT, [0, 0.13, 0], { alpha: 0.5, emissive: 0.9, detail: 36 }],
  ['ring', [R.lightRadius * 2, 0.12], LIGHT, [0, 0.15, 0], { emissive: 1, detail: 36 }],
];
const WARNING: readonly PropPart[] = [
  ['ring', [R.radius * 2 + 0.5, 0.34], '#ff3b3b', [0, 0.16, 0], { emissive: 0.9, detail: 48 }],
];
/** Schein um den Star im Rampenlicht. */
const FAME: readonly PropPart[] = [
  ['ring', [1.3, 0.14], SLOT_COLOR, [0, 0.2, 0], { emissive: 0.9, detail: 28 }],
  ['ball', [0.22], LIGHT, [0.65, 0.3, 0], { emissive: 1, detail: 8 }],
  ['ball', [0.22], LIGHT, [-0.65, 0.3, 0], { emissive: 1, detail: 8 }],
];

class SpieluhrTanzflaeche extends KitMinigame<UhrLogic, UhrEvent> {
  private props: Record<'disc' | 'dancer' | 'light' | 'warning', TransformNode> | null = null;
  private readonly fame = new Map<Slot, TransformNode>();

  constructor() {
    super(INFO, 'spieluhr', UhrLogic, UhrBot);
  }

  protected async build(stage: MinigameStage, _logic: UhrLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'draufsicht', ARENA, { zoom: 0.92 });
    await buildArena(stage, ARENA, { ort: 'dachboden', kulisse: true });
    this.props = {
      disc: buildProp(stage, 'spieluhrscheibe', DISC, 0, { y: FLOOR }),
      dancer: buildProp(stage, 'ballerina', BALLERINA, 0, { y: FLOOR }),
      light: buildProp(stage, 'rampenlicht', SPOTLIGHT, 0, { y: FLOOR }),
      warning: buildProp(stage, 'warnrand', WARNING, 0, { y: FLOOR, hidden: true }),
    };
    await stage.pace();
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      this.fame.set(slot, buildProp(stage, 'starschein', FAME, slot, { slotColor, hidden: true }));
      this.figures.set(slot, await SlotFigure.create(stage, player, { ringRadius: 0.5 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: UhrLogic): UhrEvent | null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.dash(slot) : null;
  }

  protected override status(slot: Slot, logic: UhrLogic) {
    return logic.star?.slot === slot ? 'im Rampenlicht' : undefined;
  }

  protected override banner(logic: UhrLogic) {
    if (logic.phase === 'stall') return 'Die Musik stockt! Zur Mitte!';
    return logic.clock.finale ? 'Schnelles Finale!' : undefined;
  }

  protected onEvent(event: UhrEvent, fx: Sdk.MinigameFx, logic: UhrLogic): void {
    switch (event.type) {
      case 'finale': {
        fx.sound('buzz');
        return;
      }
      case 'stall': {
        fx.sound('tick', { pitch: 0.5 });
        return;
      }
      case 'jerk': {
        fx.sound('whoosh', { pitch: 0.7 });
        fx.shake(0.35);
        return;
      }
      case 'play':
        return;
      case 'light': {
        const { x, z } = logic.light;
        fx.sound('pop', { volume: 0.4, pitch: 1.4 });
        fx.burst('sparkle', { x, y: FLOOR + 0.4, z }, LIGHT);
        return;
      }
      case 'dash': {
        fx.sound('whoosh', { volume: 0.4 });
        return;
      }
      case 'pay': {
        fx.sound('coin', { volume: 0.2 });
        return;
      }
      case 'ram': {
        const { x, z } = event.who;
        fx.sound('bump');
        fx.burst('impact', { x, y: FLOOR + 0.9, z });
        fx.shake(0.15);
        return;
      }
      case 'fall': {
        const { x, z } = event.who;
        fx.sound('fall');
        fx.burst('dust', { x, y: 0.3, z });
        return;
      }
      case 'back':
        fx.sound('pop', { volume: 0.4 });
    }
  }

  protected sync(dt: number, logic: UhrLogic): void {
    const now = logic.clock.time;
    const { props } = this;
    if (props) {
      props.disc.rotation.y = logic.angle;
      props.dancer.rotation.y = logic.angle * 2;
      props.light.position.set(logic.light.x, FLOOR, logic.light.z);
      props.light.scaling.setAll(1 + Math.sin(now * 5) * 0.03);
      props.warning.setEnabled(logic.phase !== 'play' && !this.over);
      props.warning.scaling.setAll(1 + Math.abs(Math.sin(now * 9)) * 0.02);
    }
    for (const who of logic.dancers) this.syncDancer(who, logic.star === who, now, dt);
  }

  private syncDancer(who: Dancer, star: boolean, now: number, dt: number): void {
    const y = FLOOR + 0.06 + fallHeight(who, now, 3);
    const figure = this.figures.get(who.slot);
    figure?.place(who.x, who.z, who.heading, y);
    figure?.show(walkerFigureState(who, now), dt, this.over);
    const fame = this.fame.get(who.slot);
    fame?.setEnabled(star && !this.over);
    fame?.position.set(who.x, y, who.z);
    if (fame) fame.rotation.y = now * 4;
  }
}

export const spieluhrTanzflaeche: Sdk.MinigameModule = {
  info: INFO,
  create: () => new SpieluhrTanzflaeche(),
};
