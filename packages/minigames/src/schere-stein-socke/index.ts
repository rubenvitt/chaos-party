/**
 * Schere, Stein, Socke (MG-113) – Ansicht: Waschtag im Bad. Alle stehen in einer Reihe, hinter
 * ihnen die Leine: Wer seine Socke geworfen hat, sieht sie dort trocknen, die anderen auch. Beim
 * Aufdecken springt das Zeichen groß über jede Figur, wer raus ist, muss nach hinten.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  SLOT_COLOR,
  VoteMinigame,
  type MinigameStage,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { SockeBot } from './bot.ts';
import { SCHERE_STEIN_SOCKE_INFO as INFO } from './info.ts';
import { SIGNS, SockeLogic, type Sign, type SockeEvent } from './logic.ts';

const BATH = arenaLayout({ form: 'rund', radius: 5.6 });
const LACK = { finish: 'lack', detail: 16, emissive: 0.12 } as const;
const MATT = { finish: 'matt', detail: 16 } as const;
const LINE_Y = 5.4;

const SOCK = (color: string): PropPart[] => [
  ['cyl', [0.44, 0.4, 0.8], color, [0, 0.1, 0], MATT],
  ['ball', [0.8, 0.42, 0.42], color, [0.2, -0.36, 0], MATT],
  ['cyl', [0.48, 0.48, 0.18], '#ffffff', [0, 0.5, 0], MATT],
];
const PARTS: Readonly<Record<Sign, readonly PropPart[]>> = {
  schere: [
    ['box', [0.16, 1.1, 0.08], '#dfe6ec', [0, 0.25, 0], { ...LACK, rot: [0, 0, 0.35] }],
    ['box', [0.16, 1.1, 0.08], '#c9d2da', [0, 0.25, -0.05], { ...LACK, rot: [0, 0, -0.35] }],
    ['ring', [0.42, 0.12], '#e0233d', [-0.28, -0.42, 0], { ...LACK, rot: [Math.PI / 2] }],
    ['ring', [0.42, 0.12], '#e0233d', [0.28, -0.42, 0], { ...LACK, rot: [Math.PI / 2] }],
  ],
  stein: [
    ['ball', [1.05, 0.8, 0.8], '#8a94a6', [0, 0, 0], MATT],
    ['ball', [0.6, 0.5, 0.5], '#a3adbd', [-0.24, 0.24, -0.15], MATT],
  ],
  papier: [
    ['box', [0.86, 1.08, 0.05], '#ffffff', [0, 0, 0], { ...LACK, rot: [0, 0, 0.1] }],
    ...[-0.22, 0, 0.22].map((y): PropPart => {
      return ['box', [0.6, 0.06, 0.03], '#4dabf7', [0, y, -0.05], { ...LACK, rot: [0, 0, 0.1] }];
    }),
  ],
  socke: SOCK('#ff5fa2'),
};
const LINE: readonly PropPart[] = [
  ['cyl', [0.2, 0.26, 5.8], '#c98b4f', [-5, 2.9, 0], MATT],
  ['cyl', [0.2, 0.26, 5.8], '#c98b4f', [5, 2.9, 0], MATT],
  ['cyl', [0.05, 0.05, 10], '#ffffff', [0, LINE_Y + 0.1, 0], { ...MATT, rot: [0, 0, Math.PI / 2] }],
];
const DRYING: readonly PropPart[] = [
  ...SOCK(SLOT_COLOR),
  ['box', [0.1, 0.26, 0.14], '#ffd43b', [0, 0.66, 0], LACK],
];
const STAR: readonly PropPart[] = [
  ['cyl', [1.9, 1.9, 0.12], '#ffd43b', [0, 0, 0.3], { ...LACK, rot: [Math.PI / 2], detail: 5 }],
  [
    'cyl',
    [1.9, 1.9, 0.12],
    '#ffd43b',
    [0, 0, 0.32],
    { ...LACK, rot: [Math.PI / 2, 0, Math.PI], detail: 5 },
  ],
];

class SchereSteinSocke extends VoteMinigame<'werfen' | 'zeigen', SockeEvent, SockeLogic> {
  private readonly signs = new Map<string, TransformNode>();
  private readonly drying = new Map<Slot, TransformNode>();

  constructor() {
    super(INFO, 'socke', SockeLogic, SockeBot);
  }

  protected async build(stage: MinigameStage, _logic: SockeLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'seite', BATH, { zoom: 0.76, targetY: 3 });
    await buildArena(stage, BATH, { ort: 'bad', kulisse: true });
    buildProp(stage, 'waescheleine', LINE, 0, { z: 2.6 });
    const width = Math.min(2.6, 7.8 / ctx.players.length);
    await this.seat(stage, ctx, (index, count) => ({
      x: (index - (count - 1) / 2) * width,
      z: -1,
    }));
    for (const { slot, color: slotColor } of ctx.players) {
      const x = this.homes.get(slot)?.x ?? 0;
      for (const sign of SIGNS) {
        const at = { x, y: 3.35, z: -1.2, hidden: true };
        this.signs.set(
          `${String(slot)}${sign}`,
          buildProp(stage, 'zeichen', PARTS[sign], `${String(slot)}${sign}`, at),
        );
      }
      await stage.pace();
      const at = { x, y: LINE_Y - 0.6, z: 2.6, slotColor, hidden: true };
      this.drying.set(slot, buildProp(stage, 'socke', DRYING, slot, at));
    }
    buildProp(stage, 'tagesstern', STAR, 0, { x: 3.4, y: 6.4, z: 2.4 });
    for (const sign of SIGNS.slice(0, 3)) {
      this.signs.set(
        sign,
        buildProp(stage, 'tageszeichen', PARTS[sign], sign, { x: 3.4, y: 6.4, z: 2.2 }),
      );
    }
    this.buildTimer(stage, 5, { y: 0.4, z: -3.4 });
  }

  protected override status(slot: Slot, logic: SockeLogic) {
    return logic.standing.includes(slot) ? super.status(slot, logic) : 'raus';
  }

  protected override banner(logic: SockeLogic) {
    if (logic.phase === 'werfen')
      return logic.finale ? 'Endspurt, alles zählt doppelt!' : 'Werft euer Zeichen!';
    return undefined;
  }

  protected show(event: SockeEvent | { type: 'phase' }, fx: Sdk.MinigameFx, logic: SockeLogic) {
    if (event.type === 'thrown') {
      fx.sound(event.out.length > 0 ? 'hit' : 'bump');
      if (event.socks > 1) fx.sound('buzz', { volume: 0.5 });
      for (const slot of event.out) {
        const { x, z } = this.spotOf(slot, logic);
        fx.burst('impact', { x, y: 1.2, z });
        this.send(slot, logic, { x, z: 1.3 });
      }
    } else if (event.type === 'crown') {
      const { x, z } = this.spotOf(event.slot, logic);
      fx.sound('cheer', { volume: 0.7 });
      fx.burst('confetti', { x, y: 2, z });
    } else if (event.type === 'again') {
      fx.sound('go', { volume: 0.4 });
      for (const slot of logic.slots) this.send(slot, logic);
    } else if (logic.phase === 'werfen') fx.sound('tick');
  }

  protected sync(dt: number, logic: SockeLogic): void {
    const showing = logic.phase === 'zeigen';
    const pop = showing ? Math.min(1, logic.since / 0.18) : 0;
    for (const slot of logic.slots) {
      const out = !logic.standing.includes(slot);
      this.stand(slot, logic, dt, { stunned: showing && logic.out.includes(slot) });
      for (const sign of SIGNS) {
        const node = this.signs.get(`${String(slot)}${sign}`);
        const thrown =
          showing && logic.thrown.get(slot) === sign && (!out || logic.out.includes(slot));
        node?.setEnabled(thrown);
        node?.scaling.setAll(Math.max(0.01, pop * (out ? 0.9 : 1.3)));
      }
      const sock = this.drying.get(slot);
      sock?.setEnabled(logic.wash(slot) > 0);
      if (sock) sock.rotation.z = Math.sin(logic.clock.time * 2 + slot) * 0.12;
    }
    for (const sign of SIGNS.slice(0, 3)) this.signs.get(sign)?.setEnabled(sign === logic.star);
    this.syncTimer(logic);
  }
}

export const schereSteinSocke: Sdk.MinigameModule = {
  info: INFO,
  create: () => new SchereSteinSocke(),
};
