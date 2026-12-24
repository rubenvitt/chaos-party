/**
 * Kurbelradio (MG-052) – Ansicht: vier alte Radios auf dem Dachboden. Auf der Skala zeigt ein
 * grünes Feld das gesuchte Tempo, der Pfeilkranz über dem Radio dreht sich genau so vor.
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
import { RadioBot } from './bot.ts';
import { KURBELRADIO_INFO as INFO } from './info.ts';
import { RADIO_RULES as R, RadioLogic, type Radio, type RadioEvent } from './logic.ts';

const ATTIC = arenaLayout({ form: 'eckig', halfX: 6.2, halfZ: 2.6 });
const LANE = 3.05;
const FRONT = -1.1;
/** Halbe Breite der Skala; links heißt andersherum. */
const DIAL = 1;
const GREEN = '#3ddc68';
const MATT = { finish: 'matt', detail: 14 } as const;
const LACK = { finish: 'lack', detail: 20 } as const;
const BRASS = { finish: 'metall', detail: 20 } as const;

const RADIO: readonly PropPart[] = [
  ['box', [2.6, 1.75, 0.95], '#8a4f2c', [0, 0.98, 0], LACK],
  ['box', [2.7, 0.14, 1.05], SLOT_COLOR, [0, 1.9, 0], LACK],
  ['box', [2.7, 0.14, 1.05], SLOT_COLOR, [0, 0.08, 0], LACK],
  ['box', [2.3, 0.62, 0.06], '#fff1cf', [0, 1.42, -0.49], MATT],
  ['box', [0.05, 0.62, 0.04], '#8a4f2c', [0, 1.42, -0.53], MATT],
  ['cyl', [0.95, 0.95, 0.08], '#4b3524', [-0.62, 0.62, -0.49], { ...MATT, rot: [1.57] }],
  ['cyl', [0.6, 0.6, 0.1], '#d9b98a', [-0.62, 0.62, -0.5], { ...MATT, rot: [1.57] }],
];
const FIELD: readonly PropPart[] = [
  ['box', [1, 0.5, 0.05], GREEN, [0, 0, 0], { ...MATT, emissive: 0.4 }],
];
const NEEDLE: readonly PropPart[] = [
  ['box', [0.09, 0.66, 0.06], '#e0233d', [0, 0, 0], { ...LACK, emissive: 0.3 }],
  ['ball', [0.2], '#e0233d', [0, 0.36, 0], { ...LACK, emissive: 0.3 }],
];
const CRANK: readonly PropPart[] = [
  ['cyl', [0.26, 0.26, 0.3], '#d9a441', [0, 0, 0], { ...BRASS, rot: [1.57] }],
  ['box', [0.14, 0.62, 0.1], '#d9a441', [0, 0.24, -0.14], BRASS],
  ['cyl', [0.2, 0.2, 0.4], SLOT_COLOR, [0, 0.5, -0.34], { ...LACK, rot: [1.57] }],
];
/** Pfeilkranz im Uhrzeigersinn; gespiegelt zeigt er andersherum. */
const ARROWS: readonly PropPart[] = [
  ['ring', [0.95, 0.12], GREEN, [0, 0, 0], { ...LACK, emissive: 0.4, rot: [1.57] }],
  ...[0, 1, 2].map((n): PropPart => {
    const turn = (n / 3) * Math.PI * 2;
    const at = [Math.sin(turn) * 0.475, Math.cos(turn) * 0.475, 0];
    const rot = [0, 0, -turn - Math.PI / 2];
    return ['cyl', [0, 0.42, 0.42], '#ffffff', at, { ...LACK, emissive: 0.3, rot }];
  }),
];
const NOTE: readonly PropPart[] = [
  ['ball', [0.3, 0.22, 0.2], '#2b2426', [0, 0, 0], LACK],
  ['box', [0.06, 0.6, 0.06], '#2b2426', [0.12, 0.3, 0], LACK],
  ['box', [0.26, 0.1, 0.06], '#2b2426', [0.22, 0.56, 0], LACK],
];
const STYLE = new Map<number, string>([
  [R.tempos[0], 'Walzer, gemütlich'],
  [R.tempos[1], 'Marsch, zügig'],
  [R.tempos[2], 'Polka, schnell'],
]);

type Cabinet = Record<'field' | 'needle' | 'crank' | 'arrows' | 'note', TransformNode> & {
  readonly x: number;
};

class Kurbelradio extends KitMinigame<RadioLogic, RadioEvent> {
  private readonly sets = new Map<Slot, Cabinet>();

  constructor() {
    super(INFO, 'radio', RadioLogic, RadioBot);
  }

  protected async build(stage: MinigameStage, _logic: RadioLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'seite', ATTIC, { zoom: 0.74, targetY: 1.9 });
    await buildArena(stage, ATTIC, { ort: 'dachboden', kulisse: true });
    const count = ctx.players.length;
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const x = (index - (count - 1) / 2) * LANE;
      await stage.pace();
      buildProp(stage, 'radio', RADIO, slot, { x, z: FRONT, slotColor });
      this.sets.set(slot, {
        x,
        field: buildProp(stage, 'gruenes-feld', FIELD, slot, { z: FRONT - 0.53 }),
        needle: buildProp(stage, 'zeiger', NEEDLE, slot, { x, y: 1.42, z: FRONT - 0.6 }),
        crank: buildProp(stage, 'kurbel', CRANK, slot, {
          x: x + 0.62,
          y: 0.66,
          z: FRONT - 0.6,
          slotColor,
        }),
        arrows: buildProp(stage, 'pfeilkranz', ARROWS, slot, { x: x + 0.85, y: 2.7, z: FRONT }),
        note: buildProp(stage, 'note', NOTE, slot, { hidden: true }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: RadioLogic) {
    return input.type === 'move' ? logic.turn(slot, input.x, input.y) : null;
  }

  protected override status(slot: Slot, logic: RadioLogic) {
    const radio = logic.radio(slot);
    if (!radio || radio.playing) return radio ? 'spielt ♪' : undefined;
    return radio.crank.speed * logic.station.target < -0.1 ? 'andersherum!' : undefined;
  }

  protected override banner({ clock, station }: RadioLogic) {
    if (clock.time > station.until - R.noticeS) return 'Rauschen … neuer Sender!';
    return `${STYLE.get(Math.abs(station.target)) ?? ''} ${station.target > 0 ? '↻' : '↺'}`;
  }

  protected onEvent({ type, slot }: RadioEvent, fx: Sdk.MinigameFx, logic: RadioLogic): void {
    const at = { x: this.sets.get(slot ?? 1)?.x ?? 0, y: 2.4, z: FRONT };
    switch (type) {
      case 'notice': {
        fx.sound('whoosh', { volume: 0.5, pitch: 1.6 });
        return;
      }
      case 'station': {
        fx.sound('go', { volume: 0.5, pitch: 0.7 + Math.abs(logic.station.target) * 0.4 });
        return;
      }
      case 'first': {
        fx.sound('coin');
        fx.burst('stars', at);
        return;
      }
      case 'play': {
        fx.sound('pop', { volume: 0.3, pitch: 1.3 });
        return;
      }
      case 'static': {
        fx.sound('buzz', { volume: 0.2 });
        return;
      }
      case 'groove': {
        fx.sound('coin', { volume: 0.4, pitch: 1.3 });
        fx.burst('sparkle', at);
      }
    }
  }

  protected sync(dt: number, logic: RadioLogic): void {
    for (const radio of logic.radios) this.syncOne(radio, logic, dt);
  }

  private syncOne(radio: Radio, logic: RadioLogic, dt: number): void {
    const { clock, station } = logic;
    const set = this.sets.get(radio.slot);
    const figure = this.figures.get(radio.slot);
    if (!set || !figure) return;
    const now = clock.time;
    const { x } = set;
    const { target } = station;
    const scale = DIAL / R.scaleMax;
    set.field.position.set(x + target * scale, 1.42, FRONT - 0.53);
    set.field.scaling.x = logic.band(target) * 2 * scale;
    const { speed, turns } = radio.crank;
    set.needle.position.x = x + Math.max(-R.scaleMax, Math.min(R.scaleMax, speed)) * scale;
    set.crank.rotation.z = -turns * Math.PI * 2;
    // Der Kranz macht das gesuchte Tempo vor.
    set.arrows.scaling.x = Math.sign(target);
    set.arrows.rotation.z = -now * target * Math.PI * 2;
    const playing = radio.playing && !this.over;
    set.note.setEnabled(playing);
    const beat = (now * Math.abs(target)) % 1;
    set.note.position.set(x - 0.75 + Math.sin(beat * 6) * 0.15, 2.3 + beat * 0.9, FRONT);
    // Wer Musik hat, tanzt hinter dem Radio im Takt.
    const sway = playing ? Math.sin(now * Math.abs(target) * Math.PI * 2) : 0;
    figure.place(x + sway * 0.18, 0.3, Math.PI, 1 + Math.abs(sway) * 0.14);
    figure.show({ stunned: false, moving: playing }, dt, this.over);
  }
}

export const kurbelradio: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Kurbelradio(),
};
