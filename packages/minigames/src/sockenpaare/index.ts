/**
 * Sockenpaare (MG-154) – Ansicht: Waschkeller von oben, hinten rumpelt Waschmaschine Wumms aus
 * Sockenregen. Neun Muster aus drei Farben und drei Zeichnungen. Fertige Paare hängen vorn an der
 * Leine in Slot-Farbe. Logik in `logic.ts`.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, isMoving, isStunned } from '@chaos-party/minigame-kit';
import {
  GoodsPools,
  KitMinigame,
  SLOT_COLOR,
  SlotFigure,
  buildArena,
  buildProp,
  createCamera,
  mergedPool,
  type MinigameStage,
  type NodePool,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { PaarBot } from './bot.ts';
import { SOCKENPAARE_INFO as INFO } from './info.ts';
import {
  PAAR_RULES as R,
  PATTERNS,
  PaarLogic,
  WUMMS,
  type Matcher,
  type PaarEvent,
} from './logic.ts';

const CELLAR = arenaLayout({ form: 'eckig', halfX: R.halfX + 0.3, halfZ: R.halfZ + 0.3 });
const LACK = { finish: 'lack', detail: 16 } as const;
const MATT = { finish: 'matt', detail: 12 } as const;

const COLORS = ['#ff6b6b', '#3bc9db', '#ffd43b'] as const;
const INK = ['#7a1020', '#0b4a6f', '#8a4b00'] as const;
/** Socke von oben: Schaft nach hinten (+z), Fuß nach rechts, darauf die Zeichnung. */
const socks: readonly (readonly PropPart[])[] = Array.from({ length: PATTERNS }, (_, pattern) => {
  const color = COLORS[Math.floor(pattern / R.prints)] ?? COLORS[0];
  const ink = INK[Math.floor(pattern / R.prints)] ?? INK[0];
  const print: readonly PropPart[][] = [
    // Ringel
    [-0.02, 0.24].map((z) => ['box', [0.48, 0.04, 0.13], ink, [-0.16, 0.2, z], MATT]),
    // Punkte
    [
      [-0.16, 0.24],
      [-0.16, -0.06],
      [0.2, -0.3],
    ].map(([x = 0, z = 0]) => ['cyl', [0.24, 0.24, 0.04], ink, [x, 0.2, z], MATT]),
    // Kreuz
    [0.8, -0.8].map((turn) => {
      return ['box', [0.62, 0.04, 0.12], ink, [-0.14, 0.2, 0.06], { ...MATT, rot: [0, turn] }];
    }),
  ];
  return [
    ['box', [0.46, 0.18, 0.86], color, [-0.16, 0.1, 0.1], MATT],
    ['ball', [0.95, 0.24, 0.5], color, [0.12, 0.1, -0.3], MATT],
    ['box', [0.52, 0.2, 0.18], '#ffffff', [-0.16, 0.11, 0.5], MATT],
    ...(print[pattern % R.prints] ?? []),
  ];
});
const GLITTER: readonly PropPart[] = [
  ['ring', [1.35, 0.1], '#ffb400', [0, 0.05, 0], { ...LACK, detail: 24, emissive: 0.8 }],
];
/** Wumms, dieselbe Maschine wie in Sockenregen: weiß, runde Tür, Augen. */
const MACHINE: readonly PropPart[] = [
  ['box', [2.6, 2.3, 1.7], '#f4f7fb', [0, 1.15, 0.4], LACK],
  ['box', [2.6, 0.36, 1.74], '#4dabf7', [0, 2.1, 0.4], LACK],
  ['ring', [1.5, 0.22], '#c9ced6', [0, 1.05, -0.48], { finish: 'metall', detail: 26, rot: [1.57] }],
  ['cyl', [1.35, 1.35, 0.1], '#26415e', [0, 1.05, -0.46], { ...LACK, detail: 24, rot: [1.57] }],
  ['ball', [0.36], '#ffffff', [-0.42, 2.42, -0.2], LACK],
  ['ball', [0.36], '#ffffff', [0.42, 2.42, -0.2], LACK],
  ['ball', [0.18], '#22222a', [-0.42, 2.5, -0.34], LACK],
  ['ball', [0.18], '#22222a', [0.42, 2.5, -0.34], LACK],
];
const LINE: readonly PropPart[] = [
  ['box', [3.3, 0.08, 0.1], SLOT_COLOR, [0, 1.1, 0], LACK],
  ['cyl', [0.12, 0.12, 1.2], '#8a5a3c', [-1.65, 0.6, 0], MATT],
  ['cyl', [0.12, 0.12, 1.2], '#8a5a3c', [1.65, 0.6, 0], MATT],
];
const BUBBLE: readonly PropPart[] = [
  ['cyl', [1.4, 1.4, 0.08], SLOT_COLOR, [0, -0.06, 0], { ...LACK, detail: 24 }],
  ['cyl', [1.22, 1.22, 0.1], '#fffdf5', [0, -0.02, 0], { ...MATT, detail: 24, emissive: 0.2 }],
];

class Sockenpaare extends KitMinigame<PaarLogic, PaarEvent> {
  private socks: GoodsPools | null = null;
  private glitter: NodePool<TransformNode> | null = null;
  private machine: TransformNode | null = null;
  private readonly lines = new Map<Slot, number>();
  private readonly bubbles = new Map<Slot, TransformNode>();
  /** Muster der zuletzt aufgehängten Paare. */
  private readonly hung = new Map<Slot, number[]>();

  constructor() {
    super(INFO, 'paar', PaarLogic, PaarBot);
  }

  protected async build(stage: MinigameStage, _logic: PaarLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'draufsicht', CELLAR, { zoom: 0.72 });
    await buildArena(stage, CELLAR, { ort: 'bad', kulisse: true });
    this.machine = buildProp(stage, 'waschmaschine', MACHINE, 0, WUMMS);
    const count = ctx.players.length;
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const x = (index - (count - 1) / 2) * 3.9;
      this.lines.set(slot, x);
      this.hung.set(slot, []);
      buildProp(stage, 'waescheleine', LINE, slot, { x, z: -R.halfZ - 0.75, slotColor });
      this.bubbles.set(slot, buildProp(stage, 'sockenblase', BUBBLE, slot, { slotColor }));
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
    this.socks = await GoodsPools.create(stage, 'socke', socks, 4);
    this.glitter = await mergedPool(stage, 'glitzer', GLITTER, 10);
  }

  protected input(slot: Slot, input: MinigameInput, logic: PaarLogic): PaarEvent | null {
    if (input.type === 'move') return logic.steer(slot, input.x, input.y);
    if (input.type !== 'press') return null;
    return input.button === 'a' ? logic.grab(slot) : logic.drop(slot);
  }

  protected override banner(logic: PaarLogic) {
    return logic.spinAt - logic.clock.time < R.warnS ? 'Wumms schleudert gleich!' : undefined;
  }

  protected onEvent(event: PaarEvent, fx: Sdk.MinigameFx): void {
    const at = { x: event.x, y: 1, z: event.z };
    switch (event.type) {
      case 'take':
        fx.sound('pop', { volume: 0.4 });
        return;
      case 'drop':
        fx.sound('tick', { volume: 0.3 });
        return;
      case 'warn':
        fx.sound('buzz', { volume: 0.35, pitch: 0.6 });
        return;
      case 'spin':
        fx.sound('whoosh');
        fx.burst('splash', { ...at, y: 1.4 }, '#c5f0ff');
        fx.shake(0.12);
        return;
      case 'wrong':
        fx.sound('buzz', { volume: 0.5 });
        fx.burst('smoke', at);
        return;
      case 'pair':
      case 'snatch':
      case 'won':
        if (event.slot !== undefined) this.hung.get(event.slot)?.push(event.pattern ?? 0);
        fx.sound(event.type === 'won' ? 'cheer' : event.type === 'snatch' ? 'whoosh' : 'coin');
        fx.burst(event.type === 'won' ? 'confetti' : 'sparkle', { ...at, y: 1.8 });
    }
  }

  protected sync(dt: number, logic: PaarLogic): void {
    const { glitter, machine, socks: pools } = this;
    if (!pools || !glitter) return;
    const now = logic.clock.time;
    pools.begin();
    glitter.recycle();
    if (machine) {
      const wild = logic.spinAt - now < R.warnS && !this.over ? Math.sin(now * 40) : 0;
      machine.rotation.z = wild * 0.05;
      machine.position.x = WUMMS.x + wild * 0.06;
    }
    for (const sock of logic.socks) {
      const share = Math.min(1, Math.max(0, (now - sock.flewAt) / R.flyS));
      const x = sock.fromX + (sock.x - sock.fromX) * share;
      const z = sock.fromZ + (sock.z - sock.fromZ) * share;
      const y = Math.sin(share * Math.PI) * 2.2;
      // Leicht verdreht, aber immer lesbar.
      const turn = ((sock.id * 53) % 13) * 0.09 - 0.54 + (1 - share) * 6;
      pools.put(sock.pattern, sock.id, { x, y, z }, 1.05, turn);
      if (sock.glitter && share >= 1) glitter.acquire(sock.id).position.set(x, 0.02, z);
    }
    for (const person of logic.people) this.syncPerson(person, now, dt);
    pools.end();
    glitter.sweep();
  }

  private syncPerson(person: Matcher, now: number, dt: number): void {
    const { heading, held, slot, x, z } = person;
    const bubble = this.bubbles.get(slot);
    bubble?.setEnabled(held !== null);
    if (held) {
      const side = x > R.halfX - 1.6 ? -1 : 1;
      const at = { x: x + side * 1, y: 2.5, z: z + 0.6 };
      bubble?.position.set(at.x, at.y, at.z);
      this.socks?.put(held.pattern, held.id, { ...at, y: 2.56 }, 0.95);
    }
    const line = this.lines.get(slot) ?? 0;
    const last = (this.hung.get(slot) ?? []).slice(-3);
    for (const [n, pattern] of last.entries()) {
      for (const twin of [0, 1]) {
        const at = { x: line - 1.15 + n * 1.1 + twin * 0.42, y: 1.2, z: -R.halfZ - 0.95 };
        this.socks?.put(pattern, -(slot * 10 + n * 2 + twin), at, 0.52);
      }
    }
    const figure = this.figures.get(slot);
    figure?.place(x, z, heading);
    figure?.show({ stunned: isStunned(person, now), moving: isMoving(person) }, dt, this.over);
  }
}

export const sockenpaare: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Sockenpaare(),
};
