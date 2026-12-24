/**
 * Frosch-Chor (MG-032) – Ansicht: Teich mit einem Seerosenblatt je Person rund um den Taktstein.
 * Wellenringe laufen von der Mitte nach außen; erreichen sie die Blätter, wird gequakt. Lange Töne
 * sind goldene Doppelwellen. Die Kamera lehnt sich zur Person mit dem Solo.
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
  type NodePool,
  type PropPart,
  propPool,
  SLOT_COLOR,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { FroschBot } from './bot.ts';
import { FROSCH_CHOR_INFO as INFO } from './info.ts';
import { FroschLogic, type FroschEvent, type Frog, type Tone } from './logic.ts';

const POND = arenaLayout({ form: 'rund', radius: 5.6 });
/** Abstand der Seerosen von der Mitte. */
const REACH = 4;
const WATER = '#3b8fd1';
const PAD = '#4f9a3a';
const GOLD = '#ffc21f';
const MATT = { finish: 'matt', detail: 28 } as const;
const LACK = { finish: 'lack', detail: 24 } as const;

const LAKE: readonly PropPart[] = [
  ['cyl', [11.3, 11.3, 0.08], WATER, [0, 0.02, 0], { finish: 'glanz', detail: 48 }],
  // Zielkreis: Hier kommen die Wellen an.
  ['ring', [REACH * 2, 0.07], '#ffffff', [0, 0.08, 0], { detail: 64, emissive: 0.4 }],
  ['ball', [1.5, 0.8, 1.5], '#9aa3ad', [0, 0.1, 0], MATT],
  ...[0.6, 1.7, 2.9, 4.2, 5.5].map((a): PropPart => {
    const at = [Math.cos(a) * 5.2, 0.1, Math.sin(a) * 5.2];
    return ['cyl', [0.8, 0.8, 0.05], '#6fbf4a', at, MATT];
  }),
];
/** Dirigenten-Frosch auf dem Stein, schaut zur Kamera. */
const CONDUCTOR: readonly PropPart[] = [
  ['ball', [0.9, 0.7, 0.8], '#6fcf4a', [0, 0.35, 0], LACK],
  ['ball', [0.5, 0.42, 0.2], '#fff3b0', [0, 0.28, -0.34], LACK],
  ...[-0.24, 0.24].flatMap((x): PropPart[] => [
    ['ball', [0.3], '#ffffff', [x, 0.76, -0.12], LACK],
    ['ball', [0.14], '#1d1410', [x, 0.78, -0.25], LACK],
  ]),
];
const LILY: readonly PropPart[] = [
  ['cyl', [2, 2, 0.1], PAD, [0, 0.12, 0], MATT],
  ['ring', [1.9, 0.12], SLOT_COLOR, [0, 0.18, 0], LACK],
];
/** Schallblase vor der Figur, wächst beim Quaken. */
const BUBBLE: readonly PropPart[] = [['ball', [1], SLOT_COLOR, [], { alpha: 0.65, detail: 16 }]];
/** Wellenring mit Durchmesser 2 (wird auf den Radius skaliert). */
const wave = (color: string, thick: number): readonly PropPart[] => [
  ['ring', [2, thick], color, [], { detail: 56, emissive: 0.7 }],
];
const SPOT: readonly PropPart[] = [
  ['disc', [2.6], GOLD, [0, 0.1, 0], { alpha: 0.55, emissive: 0.8, detail: 36 }],
  ['ball', [0.34], GOLD, [0, 3.3, 0], { ...LACK, emissive: 0.8 }],
  ['box', [0.07, 0.8, 0.07], GOLD, [0.15, 3.7, 0], { ...LACK, emissive: 0.8 }],
  ['box', [0.34, 0.14, 0.07], GOLD, [0.3, 4.05, 0], { ...LACK, emissive: 0.8 }],
];

class FroschChor extends KitMinigame<FroschLogic, FroschEvent> {
  private view: KitCamera | null = null;
  private props: Record<'conductor' | 'spot', TransformNode> | null = null;
  private pools: Record<'short' | 'long', NodePool<TransformNode>> | null = null;
  private readonly bubbles = new Map<Slot, TransformNode>();
  private readonly shown = new Set<number>();

  constructor() {
    super(INFO, 'frosch', FroschLogic, FroschBot);
  }

  protected async build(stage: MinigameStage, logic: FroschLogic, ctx: Sdk.MinigameContext) {
    this.view = createCamera(stage, 'verfolger', POND, { zoom: 1.02 });
    await buildArena(stage, POND, { ort: 'teich', kulisse: true });
    buildParts(stage, stage.node('teich'), LAKE, 'teich', 0);
    await stage.pace();
    this.props = {
      conductor: buildProp(stage, 'dirigent', CONDUCTOR, 0, { y: 0.42 }),
      spot: buildProp(stage, 'solo', SPOT, 0, { hidden: true }),
    };
    this.pools = {
      short: await propPool(stage, 'welle', wave('#dff4ff', 0.06), 5),
      long: await propPool(stage, 'langwelle', wave(GOLD, 0.09), 4),
    };
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const { x, z } = this.spot(index, logic);
      buildProp(stage, 'seerose', LILY, slot, { x, z, slotColor });
      this.bubbles.set(slot, buildProp(stage, 'schallblase', BUBBLE, slot, { slotColor }));
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  /** Im Halbkreis hinter und neben dem Stein, damit niemand die Wellen verdeckt. */
  private spot(index: number, logic: FroschLogic) {
    const share = (index + 0.5) / logic.frogs.length;
    const angle = Math.PI * (1.12 - 1.24 * share);
    return { x: Math.cos(angle) * REACH, z: Math.sin(angle) * REACH };
  }

  protected input(slot: Slot, input: MinigameInput, logic: FroschLogic): FroschEvent | null {
    if (input.type === 'press' && input.button === 'a') return logic.press(slot);
    return input.type === 'release' && input.button === 'a' ? logic.release(slot) : null;
  }

  protected override status(slot: Slot, logic: FroschLogic) {
    if ((logic.frog(slot)?.hoarseUntil ?? 0) > logic.clock.time) return 'heiser';
    return logic.solo === slot ? 'Solo ×3' : undefined;
  }

  protected onEvent(event: FroschEvent, fx: Sdk.MinigameFx): void {
    // Jede Person quakt in ihrer eigenen Tonhöhe, zusammen klingt es wie ein Chor.
    const pitch = 0.7 + event.slot * 0.17;
    switch (event.type) {
      case 'croak': {
        fx.sound(event.long ? 'buzz' : 'pop', { volume: event.perfect ? 0.7 : 0.4, pitch });
        if (event.perfect) fx.burst('sparkle', this.aboveSlot(event.slot), '#dff4ff');
        return;
      }
      case 'fade': {
        if (event.perfect) fx.burst('sparkle', this.aboveSlot(event.slot), GOLD);
        fx.sound('pop', { volume: event.perfect ? 0.6 : 0.3, pitch: pitch * 1.4 });
        return;
      }
      case 'hoarse': {
        fx.sound('hit', { volume: 0.3, pitch: 0.6 });
        return;
      }
      case 'solo': {
        fx.sound('coin');
        fx.burst('stars', this.aboveSlot(event.slot), GOLD);
      }
    }
  }

  private aboveSlot(slot: Slot) {
    const at = this.figures.get(slot)?.root.position;
    return { x: at?.x ?? 0, y: 1.7, z: at?.z ?? 0 };
  }

  protected sync(dt: number, logic: FroschLogic): void {
    const now = logic.clock.time;
    this.syncWaves(logic.tones, now);
    for (const [index, frog] of logic.frogs.entries()) {
      this.syncFrog(frog, this.spot(index, logic), now, dt);
    }
    const soloist = logic.frogs.findIndex((frog) => frog.slot === logic.solo);
    const spots = logic.frogs.map((_, index) => this.spot(index, logic));
    const centre = { x: 0, z: 0.4 };
    const star = spots[soloist];
    if (this.props) {
      const next = logic.tones.find((tone) => tone.at > now);
      const nod = next ? Math.max(0, 1 - (next.at - now) / 0.3) : 0;
      this.props.conductor.scaling.set(1 + nod * 0.1, 1 - nod * 0.16, 1);
      this.props.spot.setEnabled(star !== undefined && !this.over);
      if (star) this.props.spot.position.set(star.x, 0.1, star.z);
    }
    // Zwei Punkte halten den Abstand der Kamera gleich; der dritte zieht sie zum Solo.
    const lean = star ? { x: star.x * 0.4, z: star.z * 0.4 } : centre;
    this.view?.follow([{ x: -4, z: 0 }, { x: 4, z: 0 }, lean], dt);
  }

  private syncWaves(tones: readonly Tone[], now: number): void {
    for (const tone of tones) {
      this.syncWave(tone.id * 2, tone.at, tone, now);
      if (tone.until !== null) this.syncWave(tone.id * 2 + 1, tone.until, tone, now);
    }
    for (const key of this.shown) {
      if (tones.some((tone) => tone.id === Math.floor(key / 2))) continue;
      this.pools?.short.release(key);
      this.pools?.long.release(key);
      this.shown.delete(key);
    }
  }

  private syncWave(key: number, at: number, tone: Tone, now: number): void {
    const share = 1 - (at - now) / tone.travelS;
    if (share <= 0 || !this.pools) return;
    const node = this.pools[tone.until === null ? 'short' : 'long'].acquire(key);
    this.shown.add(key);
    const radius = Math.max(0.05, share * REACH);
    // Hinter den Seerosen läuft die Welle flach aus.
    node.scaling.set(radius, share > 1.12 ? 0.01 : 1, radius);
    node.position.y = share > 1.12 ? -0.3 : 0.12;
  }

  private syncFrog(frog: Frog, at: { x: number; z: number }, now: number, dt: number): void {
    const figure = this.figures.get(frog.slot);
    const croak = frog.croakAt < 0 ? 0 : Math.max(0, 1 - (now - frog.croakAt) / 0.3);
    const size = frog.holding ? 0.95 + Math.sin(now * 30) * 0.05 : croak * 0.8;
    // Schaut schräg nach vorn zur Kamera und zur Mitte.
    const heading = Math.atan2(-at.x * 0.6, -at.z - 5);
    figure?.place(at.x, at.z, heading, 0.17 + croak * 0.18);
    figure?.show({ stunned: now < frog.hoarseUntil, moving: false }, dt, this.over);
    const bubble = this.bubbles.get(frog.slot);
    bubble?.setEnabled(size > 0.02 && !this.over);
    bubble?.scaling.setAll(size);
    const [dx, dz] = [Math.sin(heading), Math.cos(heading)];
    bubble?.position.set(at.x + dx * 0.55, 1, at.z + dz * 0.55);
  }
}

export const froschChor: Sdk.MinigameModule = {
  info: INFO,
  create: () => new FroschChor(),
};
