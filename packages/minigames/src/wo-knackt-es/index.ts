/**
 * Wo knackt es? (MG-146) – Ansicht: Waldboden von oben, dicht mit Farnen bewachsen. Läuft die Welle
 * vorbei, schießt ein Farn kurz in die Höhe. Beim Auflösen sitzt an der Stelle ein Tier, und ein
 * heller Ring zeigt, wie weit es noch Punkte gab.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildCrosshair,
  buildProp,
  createCamera,
  KitMinigame,
  mergedPool,
  type MinigameStage,
  type PropPart,
  SLOT_COLOR,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { KnackBot } from './bot.ts';
import { WO_KNACKT_ES_INFO as INFO } from './info.ts';
import { CULPRITS, KNACK_RULES as R, KnackLogic, type KnackEvent, type Lamp } from './logic.ts';

const FOREST = arenaLayout({ form: 'eckig', halfX: 8.4, halfZ: 6.2 });
const LACK = { finish: 'lack', detail: 14 } as const;
const MATT = { finish: 'matt', detail: 12 } as const;

/** Farn: sechs Wedel im Kreis, ein einziges Material. */
const FERN: readonly PropPart[] = Array.from({ length: 6 }, (_, n): PropPart => {
  const angle = (n / 6) * Math.PI * 2;
  const at = [Math.sin(angle) * 0.3, 0.26, Math.cos(angle) * 0.3];
  return [
    'ball',
    [0.2, 0.12, 0.72],
    '#2f9e44',
    at,
    { finish: 'matt', detail: 6, rot: [-0.5, angle, 0] },
  ];
});
const BEAM: readonly PropPart[] = [
  ['disc', [1.7], SLOT_COLOR, [0, 0.06, 0], { alpha: 0.4, emissive: 0.8, detail: 28 }],
];
const TARGET: readonly PropPart[] = [
  ['ring', [2, 0.12], '#ffffff', [0, 0.1, 0], { emissive: 0.8, detail: 32 }],
  [
    'ring',
    [(R.points / R.perMeter) * 2, 0.1],
    '#ffe066',
    [0, 0.1, 0],
    { emissive: 0.8, detail: 40 },
  ],
];
/** Übeltäter von oben, etwa 1,4 m lang. */
const ANIMALS: Readonly<Record<(typeof CULPRITS)[number]['id'], readonly PropPart[]>> = {
  igel: [
    ['ball', [1.15, 0.8, 1.35], '#6b4428', [0, 0.4, 0.1], MATT],
    ['ball', [0.62, 0.5, 0.7], '#f0c08a', [0, 0.36, -0.66], MATT],
    ['ball', [0.2], '#17121f', [0, 0.42, -1], LACK],
    ...[-0.3, 0, 0.3].map((x): PropPart => [
      'cyl',
      [0, 0.22, 0.4],
      '#3b2413',
      [x, 0.86, 0.2],
      MATT,
    ]),
  ],
  fuchs: [
    ['ball', [0.9, 0.8, 1.4], '#f76707', [0, 0.45, 0.1], MATT],
    ['ball', [0.8, 0.7, 0.7], '#f76707', [0, 0.75, -0.7], MATT],
    ['ball', [0.36, 0.3, 0.5], '#ffffff', [0, 0.66, -1.05], MATT],
    ['cyl', [0, 0.3, 0.42], '#f76707', [-0.26, 1.2, -0.66], MATT],
    ['cyl', [0, 0.3, 0.42], '#f76707', [0.26, 1.2, -0.66], MATT],
    ['ball', [0.42, 0.42, 1], '#ffffff', [0.2, 0.5, 1.1], MATT],
  ],
  eule: [
    ['ball', [1.2, 1, 1], '#8a5a3c', [0, 0.6, 0], MATT],
    ['ball', [0.46, 0.46, 0.3], '#ffffff', [-0.26, 1, -0.36], LACK],
    ['ball', [0.46, 0.46, 0.3], '#ffffff', [0.26, 1, -0.36], LACK],
    ['ball', [0.2], '#17121f', [-0.26, 1.1, -0.48], LACK],
    ['ball', [0.2], '#17121f', [0.26, 1.1, -0.48], LACK],
    ['cyl', [0, 0.16, 0.3], '#ff922b', [0, 0.9, -0.56], { ...LACK, rot: [-Math.PI / 2] }],
  ],
  frosch: [
    ['ball', [1.3, 0.7, 1.2], '#74b816', [0, 0.38, 0], LACK],
    ['ball', [0.42], '#ffffff', [-0.36, 0.78, -0.36], LACK],
    ['ball', [0.42], '#ffffff', [0.36, 0.78, -0.36], LACK],
    ['ball', [0.2], '#17121f', [-0.36, 0.95, -0.46], LACK],
    ['ball', [0.2], '#17121f', [0.36, 0.95, -0.46], LACK],
  ],
};

class WoKnacktEs extends KitMinigame<KnackLogic, KnackEvent> {
  private readonly ferns: TransformNode[] = [];
  private readonly animals: TransformNode[] = [];
  private readonly lamps = new Map<Slot, { cross: TransformNode; beam: TransformNode }>();
  private target: TransformNode | null = null;

  constructor() {
    super(INFO, 'knack', KnackLogic, KnackBot);
  }

  protected async build(stage: MinigameStage, logic: KnackLogic, ctx: Sdk.MinigameContext) {
    // Nach rechts gerückt: Links oben liegt die Punkteliste, dort darf kein Farn zucken.
    const { camera } = createCamera(stage, 'draufsicht', FOREST, { zoom: 0.82 });
    camera.target.set(-2.3, 0, -0.7);
    await buildArena(stage, FOREST, { ort: 'wald', kulisse: true });
    const pool = await mergedPool(stage, 'farn', FERN, logic.ferns.length);
    for (const [n, { x, z }] of logic.ferns.entries()) {
      const fern = pool.acquire(n);
      fern.position.set(x, 0, z);
      fern.rotation.y = n * 1.7;
      this.ferns.push(fern);
    }
    this.target = buildProp(stage, 'ursprung', TARGET, 0, { hidden: true });
    for (const { id } of CULPRITS) {
      await stage.pace();
      this.animals.push(buildProp(stage, 'waldtier', ANIMALS[id], id, { hidden: true }));
    }
    for (const player of ctx.players) {
      const { color: slotColor, slot } = player;
      await stage.pace();
      this.lamps.set(slot, {
        cross: buildCrosshair(stage, player, { flat: true }),
        beam: buildProp(stage, 'lichtkegel', BEAM, slot, { slotColor }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player, { ringRadius: 0.55 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: KnackLogic): null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    return null;
  }

  protected override status(slot: Slot, logic: KnackLogic) {
    const lamp = logic.lamp(slot);
    if (!lamp || logic.rounds.phase !== 'loesen') return undefined;
    return lamp.gain > 0 ? `+${String(lamp.gain)}` : 'weit daneben';
  }

  protected override banner({ culprit, echo, factor, rounds }: KnackLogic) {
    if (rounds.phase === 'loesen') return CULPRITS[culprit]?.text;
    if (rounds.phase === 'warten') return undefined;
    if (factor > 1) return 'Das zählt doppelt!';
    return echo ? 'Vorsicht, Echo!' : 'Spitz die Ohren!';
  }

  protected onEvent(event: KnackEvent, fx: Sdk.MinigameFx, logic: KnackLogic): void {
    switch (event.type) {
      case 'crack':
        fx.sound('hit', { volume: 0.7, pitch: 1.5 });
        return;
      case 'echo':
        fx.sound('hit', { volume: 0.22, pitch: 1.2 });
        return;
      case 'phase':
        if (event.phase !== 'loesen') return;
        fx.sound('pop', { pitch: 0.8 });
        fx.burst('sparkle', { x: logic.origin.x, y: 1, z: logic.origin.z });
        return;
      case 'result': {
        const { gain, off, slot, x, y } = event.lamp;
        if (gain === 0 || off > 1) return;
        fx.burst('confetti', { x, y: 0.8, z: y }, this.figures.get(slot)?.player.color);
      }
    }
  }

  protected sync(dt: number, logic: KnackLogic): void {
    const { origin, rounds } = logic;
    const now = logic.clock.time;
    const solving = rounds.phase === 'loesen' || rounds.phase === 'ende';
    for (const [n, fern] of logic.ferns.entries()) {
      const node = this.ferns[n];
      if (!node) continue;
      const twitch = logic.twitch(fern);
      // Unter dem Tier ducken sich die Farne weg.
      const near = solving && Math.hypot(fern.x - origin.x, fern.z - origin.z) < 1.5;
      node.scaling.setAll(near ? 0.4 : 0.95 + twitch * 0.85);
      node.position.y = twitch * 0.5;
      node.rotation.z = Math.sin(now * 38) * twitch * 0.3;
    }
    for (const [n, animal] of this.animals.entries()) {
      animal.setEnabled(solving && n === logic.culprit);
      const pop = Math.min(1, rounds.since(now) / 0.25);
      animal.position.set(origin.x, 0.1 + Math.abs(Math.sin(now * 6)) * 0.25, origin.z);
      animal.scaling.setAll(solving ? 1.35 * Math.max(0.05, pop) : 1);
    }
    this.target?.setEnabled(solving);
    this.target?.position.set(origin.x, 0.3, origin.z);
    for (const [index, lamp] of logic.lamps.entries()) this.place(lamp, index, logic, dt, solving);
  }

  private place(lamp: Lamp, index: number, logic: KnackLogic, dt: number, solving: boolean): void {
    const light = this.lamps.get(lamp.slot);
    light?.cross.position.set(lamp.x, 1.5 + index * 0.05, lamp.y);
    light?.beam.position.set(lamp.x, 0.5 + index * 0.03, lamp.y);
    const x = (index - (logic.lamps.length - 1) / 2) * 3.4;
    const figure = this.figures.get(lamp.slot);
    figure?.place(x, -7.3, solving ? Math.PI : Math.atan2(lamp.x - x, lamp.y + 7.3));
    const cheers = solving && lamp.off < 1;
    figure?.show(
      { stunned: solving && lamp.gain === 0, dashing: cheers, moving: false },
      dt,
      this.over,
    );
  }
}

export const woKnacktEs: Sdk.MinigameModule = {
  info: INFO,
  create: () => new WoKnacktEs(),
};
