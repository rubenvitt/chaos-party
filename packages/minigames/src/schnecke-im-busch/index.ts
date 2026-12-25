/**
 * Schnecke im Busch (MG-221) – Ansicht: drei Reihen Büsche, die Kamera folgt der Schnecke. Jeder Busch
 * hat zwei schmale Lücken, in denen ihre Spur aufblitzt. Die Figuren schleichen vor dem Busch mit,
 * und wer gedrückt hat, springt hoch.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  KitMinigame,
  type KitCamera,
  mergedPool,
  type MinigameStage,
  type PropPart,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { SchneckeBot } from './bot.ts';
import { SCHNECKE_IM_BUSCH_INFO as INFO } from './info.ts';
import { SCHNECKE_RULES as R, SchneckeLogic, type SchneckeEvent, type Watcher } from './logic.ts';

const BED = arenaLayout({ form: 'eckig', halfX: 10, halfZ: 7.4 });
const LACK = { finish: 'lack', detail: 16 } as const;
const MATT = { finish: 'matt', detail: 12 } as const;
/** Punkte der Schleimspur hinter der Schnecke, je so viele Sekunden auseinander. */
const TRAIL = 14;
const TRAIL_S = 0.28;

/** Drei Büschel mit den beiden Lücken dazwischen, als Anteile der Breite. */
const CLUMPS = [
  [0, R.gaps[0] - 0.035],
  [R.gaps[0] + 0.035, R.gaps[1] - 0.035],
  [R.gaps[1] + 0.035, 1],
] as const;
const BUSH: readonly PropPart[] = CLUMPS.flatMap(([from, to], n): PropPart[] => {
  const width = (to - from) * R.bushHalf * 2;
  const x = ((from + to) / 2 - 0.5) * R.bushHalf * 2;
  const high = 1.75 + (n % 2) * 0.3;
  return [
    ['ball', [width, high, 1.7], '#2f9e44', [x, high * 0.42, 0], MATT],
    ['box', [width * 0.98, 0.9, 0.9], '#2f9e44', [x, 0.42, -0.2], MATT],
    ['ball', [width * 0.7, 0.8, 1.1], '#2f9e44', [x + 0.1, high * 0.82, 0.1], MATT],
  ];
});
const BERRIES: readonly PropPart[] = [-1.3, -0.5, 0.15, 0.9, 1.45].map((x, n): PropPart => {
  return ['ball', [0.2], '#e03131', [x, 0.75 + (n % 3) * 0.28, -0.82], LACK];
});
/** Schnecke, kriecht nach +x. */
const SNAIL: readonly PropPart[] = [
  ['ball', [1.7, 0.34, 0.6], '#e8c39e', [0, 0.18, 0], LACK],
  ['ball', [0.42, 0.78, 0.42], '#e8c39e', [0.68, 0.46, 0], LACK],
  ['ball', [1, 1, 0.62], '#f76707', [-0.12, 0.66, 0], LACK],
  ['ring', [0.56, 0.12], '#ffd8a8', [-0.12, 0.66, -0.3], { ...LACK, rot: [Math.PI / 2] }],
  ['cyl', [0.07, 0.07, 0.46], '#e8c39e', [0.76, 0.98, -0.12], { ...LACK, rot: [0, 0, -0.3] }],
  ['cyl', [0.07, 0.07, 0.46], '#e8c39e', [0.76, 0.98, 0.12], { ...LACK, rot: [0, 0, -0.3] }],
  ['ball', [0.17], '#17121f', [0.84, 1.22, -0.12], LACK],
  ['ball', [0.17], '#17121f', [0.84, 1.22, 0.12], LACK],
];
const SLIME: readonly PropPart[] = [
  ['ball', [0.55, 0.05, 0.42], '#e7f5ff', [0, 0.04, 0], { ...LACK, emissive: 0.5 }],
];
const GLINT: readonly PropPart[] = [
  ...[0, 1, 2, 3].map((n): PropPart => {
    const angle = (n * Math.PI) / 2;
    const at = [-Math.sin(angle) * 0.42, 1.1 + Math.cos(angle) * 0.42, -1];
    return ['cyl', [0, 0.3, 0.84], '#fff9db', at, { emissive: 1, detail: 8, rot: [0, 0, angle] }];
  }),
  ['ball', [0.36], '#ffffff', [0, 1.1, -1], { ...LACK, emissive: 1 }],
];

class SchneckeImBusch extends KitMinigame<SchneckeLogic, SchneckeEvent> {
  private camera: KitCamera | null = null;
  private snail: TransformNode | null = null;
  private glint: TransformNode | null = null;
  private readonly bushes: TransformNode[] = [];
  private readonly slime: TransformNode[] = [];
  private readonly spots = new Map<Slot, { x: number; z: number }>();

  constructor() {
    super(INFO, 'schnecke', SchneckeLogic, SchneckeBot);
  }

  protected async build(stage: MinigameStage, logic: SchneckeLogic, ctx: Sdk.MinigameContext) {
    this.camera = createCamera(stage, 'verfolger', BED, { zoom: 0.95, targetY: 1.1 });
    // Etwas steiler, sonst stünden die Figuren vor der Schnecke.
    this.camera.camera.beta = 0.8;
    await buildArena(stage, BED, { ort: 'garten', kulisse: true });
    const bushes = await mergedPool(stage, 'busch', BUSH, logic.bushes.length);
    for (const [n, { way, x, z }] of logic.bushes.entries()) {
      const bush = bushes.acquire(n);
      bush.position.set(x, 0, z);
      // Die Lücken liegen in Laufrichtung gleich, auch auf dem Rückweg.
      bush.rotation.y = way > 0 ? 0 : Math.PI;
      this.bushes.push(bush);
      buildProp(stage, 'beeren', BERRIES, n, { x, z });
    }
    this.snail = buildProp(stage, 'schnecke', SNAIL, 0);
    this.glint = buildProp(stage, 'glitzern', GLINT, 0, { hidden: true });
    const slime = await mergedPool(stage, 'schleimspur', SLIME, TRAIL);
    for (let n = 0; n < TRAIL; n++) this.slime.push(slime.acquire(n));
    for (const player of ctx.players) {
      await stage.pace();
      this.figures.set(player.slot, await SlotFigure.create(stage, player, { ringRadius: 0.5 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: SchneckeLogic): SchneckeEvent | null {
    return input.type === 'press' && input.button === 'a' ? logic.press(slot) : null;
  }

  protected override status(slot: Slot, logic: SchneckeLogic) {
    const watcher = logic.watcher(slot);
    if (!watcher) return undefined;
    if (logic.hidden) return watcher.lead === null ? undefined : 'gedrückt ✓';
    if (logic.clock.time >= logic.shownUntil) return undefined;
    if (watcher.lead === null) return 'zu spät!';
    return watcher.gain > 0 ? `+${String(watcher.gain)}` : 'viel zu früh';
  }

  protected override banner({ clock, factor, hidden, shownUntil }: SchneckeLogic) {
    if (clock.time < shownUntil && !hidden) return 'Da ist sie wieder!';
    if (!hidden) return undefined;
    return factor > 1 ? 'Wann kommt sie? Zählt doppelt!' : 'Wann kommt sie heraus?';
  }

  protected onEvent(event: SchneckeEvent, fx: Sdk.MinigameFx, logic: SchneckeLogic): void {
    const { x, z } = logic.snail();
    switch (event.type) {
      case 'enter':
        fx.sound('whoosh', { volume: 0.25, pitch: 1.3 });
        return;
      case 'glint':
        fx.sound('tick', { volume: 0.5, pitch: 1.8 });
        fx.burst('sparkle', { x, y: 1, z: z - 1 });
        return;
      case 'press':
        fx.sound('pop', { volume: 0.35 });
        return;
      case 'leave': {
        fx.sound('score', { volume: 0.4 });
        const winner = event.best === null ? undefined : this.figures.get(event.best);
        const at = winner?.root.position;
        if (at) fx.burst('confetti', { x: at.x, y: 1.8, z: at.z }, winner.player.color);
      }
    }
  }

  protected sync(dt: number, logic: SchneckeLogic): void {
    const now = logic.clock.time;
    const at = logic.snail();
    // Das Haus wippt beim Kriechen, drinnen ist sie nicht zu sehen.
    this.snail?.setEnabled(!logic.hidden);
    this.snail?.position.set(at.x, 0.04, at.z);
    this.snail?.rotation.set(0, at.way > 0 ? 0 : Math.PI, Math.sin(now * 6) * 0.03);
    const { bush, glint } = logic;
    this.glint?.setEnabled(logic.hidden && glint !== null);
    if (bush && glint !== null) {
      const share = R.gaps[glint] ?? 0.5;
      this.glint?.position.set(bush.x + (share * 2 - 1) * R.bushHalf * bush.way, 0, bush.z);
    }
    for (const [n, node] of this.slime.entries()) {
      const then = now - (n + 2) * TRAIL_S;
      const inside = logic.bushes.some(({ enterAt, leaveAt }) => then > enterAt && then < leaveAt);
      node.setEnabled(then > 0 && !inside);
      const spot = logic.snail(Math.max(0, then));
      node.position.set(spot.x, 0.02, spot.z);
      node.scaling.setAll(1 - n / TRAIL / 2);
    }
    for (const [n, node] of this.bushes.entries()) {
      // Der Busch, in dem sie steckt, raschelt.
      const rustles = logic.hidden && n === logic.at;
      node.scaling.y = rustles ? 1 + Math.sin(now * 13) * 0.02 : 1;
    }
    for (const [index, watcher] of logic.watchers.entries()) this.place(watcher, index, logic, dt);
    this.camera?.follow([{ x: at.x * 0.85, z: at.z - 0.8 }], dt);
  }

  private place(watcher: Watcher, index: number, logic: SchneckeLogic, dt: number): void {
    const { lead, slot } = watcher;
    const shown = !logic.hidden && logic.clock.time < logic.shownUntil;
    const bush = (shown ? logic.bushes[logic.at - 1] : logic.bush) ?? logic.bushes.at(-1);
    // Zwei links, zwei rechts vom Busch: So verdecken sie weder die Lücken noch ein Busch sie.
    const side = (index % 2 === 0 ? -1 : 1) * (index < 2 ? 2.45 : 3.35);
    const to = { x: (bush?.x ?? 0) + side, z: (bush?.z ?? 0) - 2.9 };
    const at = this.spots.get(slot) ?? { ...to };
    this.spots.set(slot, at);
    const gap = Math.hypot(to.x - at.x, to.z - at.z);
    const step = gap > 0.05 ? Math.min(1, (dt * 4.6) / gap) : 0;
    at.x += (to.x - at.x) * step;
    at.z += (to.z - at.z) * step;
    const moving = gap > 0.15;
    const figure = this.figures.get(slot);
    figure?.place(at.x, at.z, moving ? Math.atan2(to.x - at.x, to.z - at.z) : shown ? Math.PI : 0);
    const pressed = logic.hidden && lead !== null;
    const stunned = shown && watcher.gain === 0;
    figure?.show({ stunned, dashing: pressed && !moving, moving }, dt, this.over);
  }
}

export const schneckeImBusch: Sdk.MinigameModule = {
  info: INFO,
  create: () => new SchneckeImBusch(),
};
