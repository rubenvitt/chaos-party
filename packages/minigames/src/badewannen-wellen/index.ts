/**
 * Badewannen-Wellen (MG-030) – Ansicht: Badewanne von oben vorn. Jede Ente trägt einen Reif in der
 * Farbe der Person, deren Welle sie zuletzt überrollt hat. Der dünne Kreis um den Schwimmring
 * wächst mit der Pause: So weit käme die nächste Welle.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, fallHeight, isOut } from '@chaos-party/minigame-kit';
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
import { WannenBot } from './bot.ts';
import { BADEWANNEN_WELLEN_INFO as INFO } from './info.ts';
import { WANNE_RULES as R, WannenLogic, type Bather, type Duck, type WanneEvent } from './logic.ts';

const ARENA = arenaLayout({ form: 'eckig', halfX: R.halfX, halfZ: R.halfZ });
const WATER = '#4fc3ea';
const YELLOW = '#ffd43b';
const LACK = { finish: 'lack', detail: 18 } as const;
const WATER_Y = 0.12;

const TUB: readonly PropPart[] = [
  ['box', [R.halfX * 2 + 0.6, 0.1, R.halfZ * 2 + 0.6], WATER, [0, 0.05, 0], LACK],
  ['cyl', [1.5, 1.5, 0.03], '#2f8fbd', [0, 0.11, 0], { ...LACK, detail: 28 }],
  ...[-5.6, -3.2, 3.6, 5.8].map((x, n): PropPart => {
    const z = n % 2 ? 3.4 : -3.2;
    return ['ball', [0.9, 0.35, 0.8], '#ffffff', [x, 0.12, z], { finish: 'matt', detail: 12 }];
  }),
];
const DUCK: readonly PropPart[] = [
  ['ball', [0.62, 0.5, 0.8], YELLOW, [0, 0.24, 0], LACK],
  ['ball', [0.44], YELLOW, [0, 0.62, 0.2], LACK],
  ['box', [0.24, 0.08, 0.22], '#ff8a1f', [0, 0.58, 0.46], LACK],
  ['ball', [0.32, 0.1, 0.1], '#1d1410', [0, 0.72, 0.36], { detail: 8 }],
];
const HOOP: readonly PropPart[] = [
  ['ring', [0.95, 0.24], SLOT_COLOR, [0, 0.14, 0], { ...LACK, emissive: 0.35 }],
  ['ball', [0.24], SLOT_COLOR, [0, 0.9, 0.16], { ...LACK, emissive: 0.35 }],
];
const FLOAT: readonly PropPart[] = [
  ['ring', [R.ringRadius * 2, 0.36], SLOT_COLOR, [0, 0.14, 0], { ...LACK, detail: 26 }],
  ...[0, 1, 2].map((n): PropPart => {
    const angle = (n / 3) * Math.PI * 2;
    const at = [Math.sin(angle) * R.ringRadius, 0.14, Math.cos(angle) * R.ringRadius];
    return ['box', [0.2, 0.4, 0.4], '#ffffff', at, { ...LACK, rot: [0, angle] }];
  }),
];
/** Ring mit 1 m Halbmesser: laufende Welle und Reichweite der nächsten. */
const WAVE: readonly PropPart[] = [
  ['ring', [2, 0.16], SLOT_COLOR, [0, 0.12, 0], { emissive: 0.6, detail: 40 }],
  ['ring', [1.8, 0.1], '#ffffff', [0, 0.1, 0], { emissive: 0.4, detail: 40 }],
];
const REACH: readonly PropPart[] = [
  ['ring', [2, 0.03], SLOT_COLOR, [0, 0.03, 0], { alpha: 0.6, emissive: 0.4, detail: 40 }],
];
const PLUG: readonly PropPart[] = [
  ['cyl', [0.8, 1, 0.24], '#3b4660', [0, 0.12, 0], LACK],
  ['ring', [0.5, 0.1], '#c9d2de', [0, 0.36, 0], { finish: 'metall', rot: [Math.PI / 2] }],
];
/** Strudel: dunkles Loch und drei Arme, die sich nach innen drehen. */
const WHIRL: readonly PropPart[] = [
  ['disc', [R.drain * 2], '#12506e', [0, 0.04, 0], { detail: 28 }],
  ...[1.9, 3.2, 4.6].map((size, n): PropPart => {
    const at = [0.12 * n, 0.04, 0.1 * n];
    return ['ring', [size, 0.1], n % 2 ? '#ffffff' : '#a5e4f7', at, { emissive: 0.3, detail: 32 }];
  }),
  ...[0, 1, 2].map((n): PropPart => {
    const angle = (n / 3) * Math.PI * 2;
    const at = [Math.cos(angle) * 1.6, 0.05, Math.sin(angle) * 1.6];
    return ['box', [1.6, 0.03, 0.2], '#e8f8ff', at, { emissive: 0.3, rot: [0, 0.7 - angle] }];
  }),
];

type Gear = Record<'float' | 'wave' | 'reach', TransformNode>;

class BadewannenWellen extends KitMinigame<WannenLogic, WanneEvent> {
  private drain: Record<'plug' | 'whirl', TransformNode> | null = null;
  private ducks: readonly { body: TransformNode; hoops: ReadonlyMap<Slot, TransformNode> }[] = [];
  private readonly gear = new Map<Slot, Gear>();

  constructor() {
    super(INFO, 'wanne', WannenLogic, WannenBot);
  }

  protected async build(stage: MinigameStage, logic: WannenLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', ARENA, {
      position: { x: 0, y: 11.6, z: -9.4 },
      target: { x: 0, y: 0, z: -0.3 },
    });
    await buildArena(stage, ARENA, { ort: 'bad', kulisse: true });
    buildParts(stage, stage.node('badewasser'), TUB, 'badewasser', 0);
    await stage.pace();
    this.drain = {
      plug: buildProp(stage, 'stoepsel', PLUG, 0, { y: WATER_Y }),
      whirl: buildProp(stage, 'strudel', WHIRL, 0, { y: WATER_Y, hidden: true }),
    };
    const ducks: { body: TransformNode; hoops: Map<Slot, TransformNode> }[] = [];
    for (const { id } of logic.ducks) {
      await stage.pace();
      const body = buildProp(stage, 'ente', DUCK, id);
      const hoops = new Map<Slot, TransformNode>();
      for (const { slot, color: slotColor } of ctx.players) {
        const options = { slotColor, parent: body, hidden: true };
        hoops.set(slot, buildProp(stage, 'entenreif', HOOP, `${id}-${slot}`, options));
      }
      ducks.push({ body, hoops });
    }
    this.ducks = ducks;
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      this.gear.set(slot, {
        float: buildProp(stage, 'schwimmring', FLOAT, slot, { slotColor }),
        wave: buildProp(stage, 'farbwelle', WAVE, slot, { slotColor, hidden: true }),
        reach: buildProp(stage, 'wellenweite', REACH, slot, { slotColor }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player, { badgeHeight: 2.1 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: WannenLogic): WanneEvent | null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.splash(slot) : null;
  }

  protected override status(slot: Slot, logic: WannenLogic) {
    const mine = logic.ducks.filter((duck) => duck.owner === slot && !duck.sunk).length;
    return `Enten: ${mine}`;
  }

  protected override banner(logic: WannenLogic) {
    if (logic.phase === 'gurgle') return 'Der Stöpsel gluckert!';
    if (logic.phase === 'whirl') return 'Strudel! Weg von der Mitte!';
    return logic.last ? 'Letzte Runde zählt doppelt!' : undefined;
  }

  protected onEvent(event: WanneEvent, fx: Sdk.MinigameFx): void {
    switch (event.type) {
      case 'jump': {
        fx.sound('whoosh', { volume: 0.3 });
        return;
      }
      case 'phase': {
        if (event.phase === 'gurgle') fx.sound('buzz', { volume: 0.5, pitch: 0.7 });
        if (event.phase === 'whirl') fx.sound('whoosh', { pitch: 0.5 });
        return;
      }
      case 'wave': {
        const { x, z } = event.wave;
        fx.sound('splash', { volume: 0.7 });
        fx.burst('splash', { x, y: 0.4, z }, WATER);
        return;
      }
      case 'wave-gone':
        return;
      case 'dye': {
        fx.sound('pop', { volume: 0.25, pitch: 1.4 });
        return;
      }
      case 'sunk': {
        fx.sound('pop', { volume: 0.5, pitch: 0.6 });
        return;
      }
      case 'count': {
        if (event.saved.length > 0) fx.sound('score');
        for (const { x, z } of event.saved) fx.burst('stars', { x, y: 0.9, z });
        return;
      }
      case 'fall': {
        fx.sound('fall');
        fx.burst('splash', { x: event.who.x, y: 0.3, z: event.who.z }, WATER);
        return;
      }
      case 'back':
        fx.sound('pop', { volume: 0.4 });
    }
  }

  protected sync(dt: number, logic: WannenLogic): void {
    const now = logic.clock.time;
    const { drain } = this;
    if (drain) {
      const spinning = logic.phase === 'whirl';
      const wiggle = logic.phase === 'gurgle' ? Math.sin(now * 40) * 0.08 : 0;
      drain.plug.setEnabled(!spinning);
      drain.plug.position.set(wiggle, WATER_Y + Math.abs(wiggle) * 2, 0);
      drain.whirl.setEnabled(spinning && !this.over);
      drain.whirl.rotation.y = now * 7;
    }
    for (const duck of logic.ducks) this.syncDuck(duck, now);
    for (const who of logic.bathers) this.syncBather(who, logic, now, dt);
    for (const { wave } of this.gear.values()) wave.setEnabled(false);
    for (const wave of this.over ? [] : logic.waves) {
      const node = this.gear.get(wave.by)?.wave;
      node?.setEnabled(true);
      node?.position.set(wave.x, WATER_Y, wave.z);
      const r = Math.max(0.2, logic.waveRadius(wave));
      node?.scaling.set(r, 1, r);
    }
  }

  private syncDuck({ id, x, z, vx, vz, owner, sunk }: Duck, now: number): void {
    const view = this.ducks[id];
    if (!view) return;
    view.body.setEnabled(!sunk);
    view.body.position.set(x, WATER_Y + Math.sin(now * 3 + id) * 0.04, z);
    if (Math.hypot(vx, vz) > 0.3) view.body.rotation.y = Math.atan2(vx, vz);
    view.body.rotation.z = Math.sin(now * 2.6 + id * 2) * 0.1;
    for (const [slot, hoop] of view.hoops) hoop.setEnabled(slot === owner);
  }

  private syncBather(who: Bather, logic: WannenLogic, now: number, dt: number): void {
    const out = isOut(who);
    const y = WATER_Y + logic.height(who) + fallHeight(who, now, 3);
    const figure = this.figures.get(who.slot);
    figure?.place(who.x, who.z, who.heading, y - 0.25);
    figure?.show({ stunned: false, moving: who.splashAt !== null }, dt, this.over);
    const gear = this.gear.get(who.slot);
    gear?.float.position.set(who.x, y, who.z);
    if (gear) gear.float.rotation.y = who.heading;
    gear?.reach.setEnabled(!out && !this.over);
    gear?.reach.position.set(who.x, WATER_Y, who.z);
    const r = logic.reach(who);
    gear?.reach.scaling.set(r, 1, r);
  }
}

export const badewannenWellen: Sdk.MinigameModule = {
  info: INFO,
  create: () => new BadewannenWellen(),
};
