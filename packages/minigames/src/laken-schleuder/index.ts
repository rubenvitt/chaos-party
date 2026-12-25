/**
 * Laken-Schleuder (MG-225) – Ansicht: feste Kamera, vorn das eine Paar, hinten das andere, dazwischen
 * die Hecke. Die Laken rücken nach links und rechts. Schließt sich der Ring um die Bombe, ist „Hopp“.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arcPosition, arenaLayout, type Side } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildEmblem,
  buildProp,
  createCamera,
  type MinigameStage,
  PairMinigame,
  type PropPart,
  sideColor,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { SheetBot } from './bot.ts';
import { LAKEN_SCHLEUDER_INFO as INFO } from './info.ts';
import { SheetLogic, type SheetEvent } from './logic.ts';

const SHORE = arenaLayout({ form: 'eckig', halfX: 6, halfZ: 3.4 });
const MATT = { finish: 'matt', detail: 14 } as const;
const LACK = { finish: 'lack', detail: 24 } as const;
/** Vorn spielt die erste Seite, hinten die zweite. */
const ROW = [-2.1, 2.1] as const;
const SHEET_Y = 0.95;
const HOLD = 1.75;

const HEDGE: readonly PropPart[] = [
  ['box', [11.4, 0.7, 0.5], '#3f8f46', [0, 0.35, 0], MATT],
  ...Array.from({ length: 13 }, (_, n): PropPart => {
    const color = n % 2 ? '#57a852' : '#4a9a4c';
    return ['ball', [1, 0.6, 0.7], color, [-5.4 + n * 0.9, 0.72, 0], MATT];
  }),
];
/** Laken (x −1 … 1), wird je Seite gestreckt; Streifen in der Farbe des Teams. */
const sheet = (color: string): readonly PropPart[] => [
  ['box', [2, 0.06, 1.3], '#ffffff', [0, 0, 0], MATT],
  ['box', [2.02, 0.07, 0.16], color, [0, 0.01, 0.42], MATT],
  ['box', [2.02, 0.07, 0.16], color, [0, 0.01, -0.42], MATT],
];
const POST: readonly PropPart[] = [
  ['cyl', [0.2, 0.26, 1.5], '#8a5a3c', [0, 0.75, 0], MATT],
  ['ball', [0.34], '#ffd43b', [0, 1.55, 0], LACK],
];
const BOMB: readonly PropPart[] = [
  ['ball', [0.72, 0.66, 0.72], '#38b6e8', [0, 0, 0], { ...LACK, emissive: 0.25 }],
  ['cyl', [0.06, 0.2, 0.2], '#1f86bd', [0, 0.4, 0], LACK],
  ['ball', [0.2, 0.14, 0.1], '#ffffff', [-0.16, 0.2, -0.24], LACK],
];
const SPOT: readonly PropPart[] = [
  ['disc', [1], '#2b3142', [0, 0, 0], { alpha: 0.35, detail: 28 }],
  ['ring', [1.5, 0.1], '#ffffff', [0, 0.02, 0], { emissive: 0.7, detail: 32 }],
];
const HOPP: readonly PropPart[] = [
  ['ring', [1.2, 0.13], '#ffc93c', [0, 0, 0], { ...LACK, emissive: 0.9, detail: 36 }],
];

class LakenSchleuder extends PairMinigame<SheetLogic, SheetEvent> {
  private sheets: readonly TransformNode[] = [];
  private readonly posts = new Map<Side, TransformNode>();
  private bomb: TransformNode | null = null;
  private spot: TransformNode | null = null;
  private hopp: TransformNode | null = null;
  private flungAt: [number, number] = [-9, -9];

  constructor() {
    super(INFO, 'laken', SheetLogic, SheetBot);
  }

  protected async build(stage: MinigameStage, logic: SheetLogic) {
    createCamera(stage, 'fest', SHORE, {
      position: { x: 0, y: 9.6, z: -10.6 },
      target: { x: 0, y: 0.7, z: 1.5 },
    });
    await buildArena(stage, SHORE, { ort: 'teich', kulisse: true });
    buildProp(stage, 'hecke', HEDGE, 0, { compact: true });
    this.sheets = ([0, 1] as const).map((side) =>
      buildProp(stage, 'laken', sheet(sideColor(side)), side, { compact: true }),
    );
    for (const side of [0, 1] as const) {
      buildEmblem(stage, side, { x: -5.1, y: 0.04, z: ROW[side], scale: 0.75 });
      this.posts.set(
        side,
        buildProp(stage, 'pfosten', POST, side, { compact: true, hidden: true }),
      );
    }
    this.bomb = buildProp(stage, 'wasserbombe', BOMB, 0, { compact: true });
    this.spot = buildProp(stage, 'landepunkt', SPOT, 0);
    this.hopp = buildProp(stage, 'hoppring', HOPP, 0, { hidden: true });
    await this.addFigures(stage, logic, { ringRadius: 0.5 });
  }

  protected input(slot: Slot, input: MinigameInput, logic: SheetLogic) {
    if (input.type === 'move' || input.type === 'pick' || input.button !== 'a') return null;
    return input.type === 'press' ? logic.press(slot) : logic.release(slot);
  }

  protected override banner(logic: SheetLogic): string {
    const { bomb } = logic;
    if (bomb.state === 'held' && logic.clock.time >= bomb.hoppAt - 0.1) return 'Hopp!';
    return logic.sidesText;
  }

  protected override status(slot: Slot, logic: SheetLogic) {
    return logic.sheets[logic.sideOf(slot)].taut ? 'zu straff!' : undefined;
  }

  protected onEvent(event: SheetEvent, fx: Sdk.MinigameFx, logic: SheetLogic): void {
    const z = ROW[event.side];
    switch (event.type) {
      case 'hopp': {
        fx.sound('go', { volume: 0.5, pitch: 1.3 });
        return;
      }
      case 'catch': {
        fx.sound('pop', { pitch: 0.8 });
        fx.burst('sparkle', { x: event.at, y: SHEET_Y + 0.4, z });
        return;
      }
      case 'fling': {
        this.flungAt[event.side] = logic.clock.time;
        fx.sound('whoosh', { pitch: event.together ? 1.3 : 0.9 });
        if (event.together) fx.burst('stars', { x: 0, y: 1.6, z });
        return;
      }
      case 'taut':
      case 'splash': {
        fx.sound('splash');
        fx.burst('splash', { x: event.at, y: event.type === 'taut' ? 1.2 : 0.3, z }, '#38b6e8');
        fx.shake(0.22);
        fx.sound('score', { volume: 0.6 });
      }
    }
  }

  protected sync(dt: number, logic: SheetLogic): void {
    const now = logic.clock.time;
    const { bomb } = logic;
    for (const { at, side, taut } of logic.sheets) {
      const node = this.sheets[side];
      const flung = Math.max(0, 0.3 - (now - this.flungAt[side]));
      const sag = taut || flung > 0 ? 0.22 : 0;
      node?.position.set(at, SHEET_Y - 0.2 + sag + flung * 1.2, ROW[side]);
      node?.scaling.set(HOLD * 0.86, 1, 1);
      const alone = logic.crews[side].length === 1;
      const post = this.posts.get(side);
      post?.setEnabled(alone);
      post?.position.set(at - HOLD, 0, ROW[side]);
      for (const slot of logic.crews[side]) {
        const end = logic.end(slot);
        const heading = (-end * Math.PI) / 2;
        const pulls = logic.pulling.has(slot);
        this.pose(
          slot,
          { x: at + end * HOLD, z: ROW[side], heading },
          { stunned: false, moving: pulls },
          dt,
        );
        const root = this.figures.get(slot)?.root;
        if (root) root.rotation.x = pulls && !this.over ? -0.35 : 0;
      }
    }
    this.bomb?.setEnabled(bomb.state !== 'gone' && !this.over);
    this.spot?.setEnabled(bomb.state === 'fly' && !this.over);
    this.hopp?.setEnabled(bomb.state === 'held' && !this.over);
    if (bomb.state === 'held') {
      const { at } = logic.sheets[bomb.side];
      this.bomb?.position.set(at, SHEET_Y + 0.15, ROW[bomb.side]);
      this.hopp?.position.set(at, SHEET_Y + 0.2, ROW[bomb.side]);
      this.hopp?.scaling.setAll(1 + Math.max(0, bomb.hoppAt - now) * 2.2);
    }
    if (bomb.state === 'fly') {
      const share = (now - bomb.start) / (bomb.until - bomb.start);
      const from = { x: bomb.from, y: SHEET_Y + 0.2, z: bomb.start === 0 ? 0 : -ROW[bomb.side] };
      const p = arcPosition(from, { x: bomb.to, z: ROW[bomb.side] }, share, 3.1);
      this.bomb?.position.set(p.x, p.y + 0.5, p.z);
      this.spot?.position.set(bomb.to, 0.05, ROW[bomb.side]);
      this.spot?.scaling.setAll(1.6 - share * 0.7);
    }
  }
}

export const lakenSchleuder: Sdk.MinigameModule = {
  info: INFO,
  create: () => new LakenSchleuder(),
};
