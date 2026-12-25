/**
 * Lügen-Kiste (MG-117) – Ansicht: Dachboden mit einer Kiste je Spieler. Eine Kiste, aus der es
 * klimpert, wackelt. Auf dem Schild darüber steht die Behauptung (Münze oder Socke), der Ring um die
 * Kiste hat die Farbe dessen, der darüber urteilt. Wer erwischt wird, dessen Nase wächst.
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
import { KisteBot } from './bot.ts';
import { LUEGEN_KISTE_INFO as INFO } from './info.ts';
import { KisteLogic, type KisteEvent, type KistePhase } from './logic.ts';

const ATTIC = arenaLayout({ form: 'eigenbereiche', zoneHalf: 2.6, gap: 0.4 });
const MATT = { finish: 'matt', detail: 14 } as const;
const LACK = { finish: 'lack', detail: 14, emissive: 0.15 } as const;

const CHEST: readonly PropPart[] = [
  ['box', [1.7, 0.75, 1.1], '#8a5a3c', [0, 0.4, 0], MATT],
  ['box', [0.16, 0.8, 1.16], '#d9a441', [-0.55, 0.41, 0], LACK],
  ['box', [0.16, 0.8, 1.16], '#d9a441', [0.55, 0.41, 0], LACK],
];
/** Deckel mit Angel hinten. */
const LID: readonly PropPart[] = [
  ['box', [1.76, 0.28, 1.16], '#a0683f', [0, 0.14, -0.55], MATT],
  ['box', [0.3, 0.34, 0.1], '#ffd43b', [0, 0.02, -1.15], LACK],
];
const GOLD: readonly PropPart[] = [
  ['ball', [1.4, 0.6, 0.9], '#ffd43b', [0, 0.8, 0], { ...LACK, emissive: 0.4 }],
  ['cyl', [0.4, 0.4, 0.08], '#ffe78a', [-0.3, 1.12, -0.2], { ...LACK, rot: [0.4] }],
  ['cyl', [0.4, 0.4, 0.08], '#ffe78a', [0.3, 1.1, -0.1], { ...LACK, rot: [-0.3, 0, 0.4] }],
];
const JUNK: readonly PropPart[] = [
  ['cyl', [0.4, 0.38, 0.7], '#ff5fa2', [-0.25, 1.2, 0], MATT],
  ['cyl', [0.46, 0.46, 0.18], '#ffffff', [-0.25, 1.56, 0], MATT],
  ['ball', [0.8, 0.42, 0.42], '#ff5fa2', [0, 0.84, 0], MATT],
];
const BOARD: readonly PropPart[] = [
  ['ball', [1.5, 1.15, 0.2], '#ffffff', [0, 0, 0.1], LACK],
  ['ball', [0.24], '#ffffff', [-0.55, -0.68, 0.1], LACK],
];
const SAYS_GOLD: readonly PropPart[] = [
  [
    'cyl',
    [0.75, 0.75, 0.1],
    '#f2c94c',
    [0, 0, -0.08],
    { ...LACK, emissive: 0.35, rot: [Math.PI / 2] },
  ],
  [
    'cyl',
    [0.5, 0.5, 0.1],
    '#ffe78a',
    [0, 0, -0.12],
    { ...LACK, emissive: 0.35, rot: [Math.PI / 2] },
  ],
];
const SAYS_JUNK: readonly PropPart[] = [
  ['cyl', [0.32, 0.3, 0.5], '#ff5fa2', [-0.12, 0.06, -0.1], LACK],
  ['cyl', [0.36, 0.36, 0.14], '#8a94a6', [-0.12, 0.34, -0.1], LACK],
  ['ball', [0.62, 0.32, 0.32], '#ff5fa2', [0.04, -0.22, -0.1], LACK],
];
const YES: readonly PropPart[] = [
  ['box', [0.16, 0.42, 0.12], '#2f9e44', [-0.2, -0.08, 0], { ...LACK, rot: [0, 0, 0.75] }],
  ['box', [0.16, 0.78, 0.12], '#2f9e44', [0.14, 0.04, 0], { ...LACK, rot: [0, 0, -0.55] }],
];
const NO: readonly PropPart[] = [0.78, -0.78].map((turn): PropPart => {
  return ['box', [0.16, 0.85, 0.12], '#e0233d', [0, 0, 0], { ...LACK, rot: [0, 0, turn] }];
});
const RING: readonly PropPart[] = [
  ['ring', [2.6, 0.14], SLOT_COLOR, [0, 0.12, 0], { ...LACK, detail: 28 }],
];
const NOSE: readonly PropPart[] = [
  ['cyl', [0.16, 0.2, 1], '#f0b48a', [0, 0, -0.5], { ...LACK, rot: [-Math.PI / 2] }],
];

const NODES = {
  deckel: LID,
  gold: GOLD,
  plunder: JUNK,
  sagtGold: SAYS_GOLD,
  sagtPlunder: SAYS_JUNK,
  glaubt: YES,
  zweifelt: NO,
  sprechblase: BOARD,
  nase: NOSE,
} as const;
type Role = keyof typeof NODES;

class LuegenKiste extends VoteMinigame<KistePhase, KisteEvent, KisteLogic> {
  private readonly nodes = new Map<string, TransformNode>();

  constructor() {
    super(INFO, 'kiste', KisteLogic, KisteBot);
  }

  protected async build(stage: MinigameStage, _logic: KisteLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', ATTIC, { zoom: 0.92, targetY: 1.7 });
    await buildArena(stage, ATTIC, { ort: 'dachboden', kulisse: true, players: ctx.players });
    await this.seat(stage, ctx, (index) => {
      const zone = ATTIC.zones[index];
      return { x: (zone?.x ?? 0) - 1.2, z: (zone?.z ?? 0) + 0.3 };
    });
    for (const { slot, color: slotColor } of ctx.players) {
      await stage.pace();
      const { x, z } = this.chest(slot);
      this.nodes.set(`kiste${String(slot)}`, buildProp(stage, 'kiste', CHEST, slot, { x, z }));
      this.nodes.set(
        `urteil${String(slot)}`,
        buildProp(stage, 'urteilsring', RING, slot, { slotColor }),
      );
      for (const role of Object.keys(NODES) as Role[]) {
        const at = { x, z, hidden: role !== 'deckel' };
        this.nodes.set(
          `${role}${String(slot)}`,
          buildProp(stage, role.toLowerCase(), NODES[role], slot, at),
        );
      }
    }
    this.buildTimer(stage, 5, { y: 0.3, z: -5.8 });
  }

  private chest(slot: Slot): { x: number; z: number } {
    const home = this.homes.get(slot) ?? { x: 0, z: 0 };
    return { x: home.x + 2, z: home.z - 0.2 };
  }

  protected override banner(logic: KisteLogic) {
    if (logic.phase === 'behaupten') {
      if (logic.last) return 'Letzte Kiste, zählt dreifach!';
      return logic.finale ? 'Doppelt! Was ist drin?' : 'Was ist in deiner Kiste?';
    }
    return logic.phase === 'urteilen' ? 'Glaubst du das?' : undefined;
  }

  protected show(event: KisteEvent | { type: 'phase' }, fx: Sdk.MinigameFx, logic: KisteLogic) {
    if (event.type === 'fresh') fx.sound(logic.rattles.size > 0 ? 'coin' : 'tick', { volume: 0.5 });
    else if (event.type === 'claims') fx.sound('pop');
    else if (event.type === 'open') {
      fx.sound('whoosh');
      for (const slot of event.liars) {
        const { x, z } = this.spotOf(slot, logic);
        fx.sound('buzz');
        fx.burst('smoke', { x, y: 1.4, z });
      }
      for (const [slot, truth] of logic.opened) {
        if (truth === 'gold') fx.burst('sparkle', { ...this.chest(slot), y: 1.2 });
      }
    }
  }

  protected sync(dt: number, logic: KisteLogic): void {
    const now = logic.clock.time;
    const open = logic.phase === 'zeigen';
    const lift = open ? Math.min(1, logic.since / 0.3) : 0;
    for (const slot of logic.slots) {
      const node = (role: Role | 'kiste' | 'urteil') => this.nodes.get(`${role}${String(slot)}`);
      const { x, z } = this.chest(slot);
      const loud = logic.phase === 'behaupten' && logic.rattles.has(slot);
      const shake = loud ? Math.sin(now * 38) * 0.05 * (Math.sin(now * 5) > 0 ? 1 : 0) : 0;
      node('kiste')?.position.set(x + shake, 0, z);
      const lid = node('deckel');
      lid?.position.set(x + shake, 0.78, z + 0.55);
      if (lid) lid.rotation.x = lift * 1.9;
      const truth = open ? (logic.opened.get(slot) ?? null) : null;
      node('gold')?.setEnabled(truth === 'gold');
      node('plunder')?.setEnabled(truth === 'plunder');
      const claim = logic.claims.get(slot) ?? null;
      node('sprechblase')?.setEnabled(claim !== null);
      for (const role of ['sprechblase', 'sagtGold', 'sagtPlunder'] as const) {
        node(role)?.position.set(x, 2.6, z);
      }
      node('sagtGold')?.setEnabled(claim === 'gold');
      node('sagtPlunder')?.setEnabled(claim === 'plunder');
      const verdict = open ? (logic.verdicts.get(logic.judge(slot)) ?? null) : null;
      node('glaubt')?.setEnabled(verdict === 'glauben');
      node('zweifelt')?.setEnabled(verdict === 'zweifeln');
      for (const role of ['glaubt', 'zweifelt'] as const)
        node(role)?.position.set(x + 1, 2.1, z - 0.3);
      // Der Ring dieses Platzes liegt um die Kiste, über die er urteilt.
      const suspect = this.chest(logic.suspect(slot));
      node('urteil')?.setEnabled(logic.phase === 'urteilen' || open);
      node('urteil')?.position.set(suspect.x, 0, suspect.z);
      this.stand(slot, logic, dt);
      const nose = node('nase');
      const spot = this.spotOf(slot, logic);
      nose?.setEnabled(logic.nose(slot) > 0);
      nose?.position.set(spot.x, spot.y + 1.12, spot.z - 0.3);
      if (nose) nose.scaling.z = 0.35 + logic.nose(slot) * 0.3;
    }
    this.syncTimer(logic);
  }
}

export const luegenKiste: Sdk.MinigameModule = {
  info: INFO,
  create: () => new LuegenKiste(),
};
