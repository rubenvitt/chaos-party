/**
 * Vogel-Melodie (MG-094) – Ansicht: Waldbühne von der Seite, oben auf dem Ast der Vogel, darunter
 * die Singenden auf ihren Baumstümpfen, vorn schleicht die Katze. Jeder Ton ist ein Pfeil in eigener
 * Farbe; der Kuckuck ruft rot umrandet.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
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
import { VogelBot } from './bot.ts';
import { VOGEL_MELODIE_INFO as INFO } from './info.ts';
import { TONES, VogelLogic, type Singer, type Tone, type VogelEvent } from './logic.ts';

const WOOD = arenaLayout({ form: 'eckig', halfX: 7, halfZ: 2.6 });
const SPACING = 3.3;
const STUMP = 0.9;
const LACK = { finish: 'lack', detail: 16 } as const;
const MATT = { finish: 'matt', detail: 12 } as const;
const UP = Math.PI / 2;
const BIRD = { x: -4.2, y: 6.6, z: 1 } as const;
const NEST = { x: 4.4, y: 6.5, z: 1 } as const;
const SIGN = { x: 0, y: 7.2, z: 0.8 } as const;
const COLORS: Record<Tone, string> = {
  hoch: '#4dabf7',
  rechts: '#37b24d',
  tief: '#ffa94d',
  links: '#be4bdb',
};
const TURN: Record<Tone, number> = { hoch: UP, rechts: 0, tief: -UP, links: Math.PI };
const PITCH: Record<Tone, number> = { hoch: 1.7, rechts: 1.35, links: 1.1, tief: 0.85 };

const BRANCH: readonly PropPart[] = [
  ['cyl', [0.4, 0.6, 14.4], '#7a4a24', [0, 5.6, 1.2], { ...MATT, rot: [0, 0, UP] }],
  ['cyl', [1.3, 1.9, 8], '#6b3f1e', [-7.4, 3.6, 1.6], MATT],
  ['ball', [3.4, 2.4, 2], '#3f8f3a', [-7.2, 8.3, 1.8], MATT],
  ['ball', [2.6, 1.8, 1.6], '#4ea647', [7, 6.3, 1.8], MATT],
];
const STUMP_PARTS: readonly PropPart[] = [
  ['cyl', [1.7, 2, STUMP], '#8a5a2e', [0, STUMP / 2, 0], MATT],
  ['cyl', [1.5, 1.5, 0.06], SLOT_COLOR, [0, STUMP + 0.01, 0], LACK],
];
/** Vogel mit Blick zur Kamera; der Kuckuck ist derselbe in Grau und Rot. */
const bird = (body: string, belly: string, tuft: string): readonly PropPart[] => [
  ['ball', [1.3, 1.3, 1.2], body, [0, 0, 0], LACK],
  ['ball', [0.9, 0.9, 0.7], belly, [0, -0.12, -0.36], LACK],
  ['ball', [0.24], '#1d1410', [-0.3, 0.26, -0.52], LACK],
  ['ball', [0.24], '#1d1410', [0.3, 0.26, -0.52], LACK],
  ['cyl', [0, 0.34, 0.5], '#ff9f1c', [0, 0.06, -0.82], { ...LACK, detail: 4, rot: [-UP] }],
  ['ball', [0.24, 0.6, 0.2], tuft, [0, 0.78, 0], LACK],
  ['ball', [0.3, 0.8, 0.7], tuft, [-0.68, 0, 0], LACK],
  ['ball', [0.3, 0.8, 0.7], tuft, [0.68, 0, 0], LACK],
];
const CAT: readonly PropPart[] = [
  ['ball', [1.5, 0.95, 0.9], '#5c5470', [0, 0.6, 0], MATT],
  ['ball', [0.95, 0.9, 0.85], '#6d6484', [0.8, 1.15, -0.1], MATT],
  ['cyl', [0, 0.34, 0.42], '#5c5470', [0.55, 1.65, -0.1], { ...MATT, detail: 4 }],
  ['cyl', [0, 0.34, 0.42], '#5c5470', [1.05, 1.65, -0.1], { ...MATT, detail: 4 }],
  // Augen vorn und hinten, weil sie sich beim Schleichen umdreht.
  ...[0.66, 1.02].flatMap((x) =>
    [-0.5, 0.3].map((z): PropPart => {
      return ['ball', [0.2], '#ffe45c', [x, 1.25, z], { ...LACK, emissive: 0.7 }];
    }),
  ),
  ['cyl', [0.18, 0.24, 1.3], '#5c5470', [-0.95, 1.15, 0], { ...MATT, rot: [0, 0, 0.5] }],
];
const arrow = (color: string, rim: string): readonly PropPart[] => [
  ['cyl', [0, 1.05, 0.8], rim, [0.5, 0, 0.1], { ...LACK, detail: 3, rot: [0, 0, -UP] }],
  ['box', [0.95, 0.52, 0.3], rim, [-0.32, 0, 0.1], LACK],
  [
    'cyl',
    [0, 0.8, 0.62],
    color,
    [0.48, 0, -0.12],
    { ...LACK, detail: 3, rot: [0, 0, -UP], emissive: 0.5 },
  ],
  ['box', [0.86, 0.32, 0.3], color, [-0.3, 0, -0.12], { ...LACK, emissive: 0.5 }],
];
const NOTE: readonly PropPart[] = [
  ['ball', [0.34, 0.26, 0.2], '#ffffff', [0, 0, 0], { ...LACK, emissive: 0.5 }],
  ['box', [0.07, 0.6, 0.07], '#ffffff', [0.14, 0.3, 0], { ...LACK, emissive: 0.5 }],
];

class VogelMelodie extends KitMinigame<VogelLogic, VogelEvent> {
  private readonly arrows = new Map<Tone, NodePool<TransformNode>>();
  private readonly calls = new Map<Tone, TransformNode>();
  private notes: NodePool<TransformNode> | null = null;
  private bird: TransformNode | null = null;
  private cuckoo: TransformNode | null = null;
  private cat: TransformNode | null = null;

  constructor() {
    super(INFO, 'vogel', VogelLogic, VogelBot);
  }

  protected async build(stage: MinigameStage, _logic: VogelLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'seite', WOOD, { zoom: 0.92, targetY: 4.1 });
    await buildArena(stage, WOOD, { ort: 'wald', kulisse: true });
    buildProp(stage, 'ast', BRANCH, 0);
    this.bird = buildProp(stage, 'vogel', bird('#ffd43b', '#fff6d6', '#ff8c1a'), 0, BIRD);
    this.cuckoo = buildProp(stage, 'kuckuck', bird('#6c7a89', '#f4f4f4', '#e0233d'), 0, NEST);
    this.cat = buildProp(stage, 'katze', CAT, 0);
    await stage.pace();
    for (const tone of TONES) {
      const parts = arrow(COLORS[tone], '#ffffff');
      this.arrows.set(tone, await propPool(stage, 'ton', parts, ctx.players.length + 1));
      this.calls.set(
        tone,
        buildProp(stage, 'kuckucksruf', arrow(COLORS[tone], '#e0233d'), tone, { hidden: true }),
      );
    }
    this.notes = await propPool(stage, 'note', NOTE, ctx.players.length * 8);
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const x = this.seat(index);
      buildProp(stage, 'baumstumpf', STUMP_PARTS, slot, { x, slotColor });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  private seat(index: number): number {
    return (index - ((this.ctx?.players.length ?? 4) - 1) / 2) * SPACING;
  }

  protected input(slot: Slot, input: MinigameInput, logic: VogelLogic): VogelEvent | null {
    return input.type === 'move' ? logic.setStick(slot, input.x, input.y) : null;
  }

  protected override status(slot: Slot, logic: VogelLogic) {
    const singer = logic.singer(slot);
    if (!singer) return undefined;
    if (logic.rounds.phase === 'fragen') return `${singer.sung.length} von ${logic.melody.length}`;
    return singer.plucked && logic.solving ? 'gerupft!' : undefined;
  }

  protected override banner({ rounds, worth }: VogelLogic) {
    if (rounds.phase === 'zeigen')
      return worth > 1
        ? `Zugabe, Töne zählen ${worth === 2 ? 'doppelt' : 'dreifach'}!`
        : 'Hört gut zu!';
    return rounds.phase === 'fragen' ? 'Jetzt nachsingen!' : undefined;
  }

  protected onEvent(event: VogelEvent, fx: Sdk.MinigameFx, logic: VogelLogic): void {
    switch (event.type) {
      case 'phase':
        if (event.phase === 'fragen') fx.sound('go');
        return;
      case 'note': {
        const { cuckoo, tone } = event.note;
        fx.sound(cuckoo ? 'buzz' : 'pop', {
          volume: 0.6,
          pitch: cuckoo ? 0.7 : PITCH[tone],
        });
        return;
      }
      case 'sing': {
        // Für alle derselbe Klang, sonst könnte man abhören.
        fx.sound('tick', { volume: 0.3 });
        return;
      }
      case 'compare': {
        const at = this.spot(event.singer, logic);
        if (!event.right) {
          fx.burst('smoke', at);
          return;
        }
        fx.sound('coin', { volume: 0.25, pitch: 0.9 + event.singer.right * 0.06 });
        return;
      }
      case 'cat': {
        fx.sound('hit', { volume: 0.6, pitch: 1.4 });
        fx.burst('smoke', this.spot(event.singer, logic), '#ffffff');
        fx.shake(0.12);
      }
    }
  }

  private spot(singer: Singer, logic: VogelLogic) {
    return { x: this.seat(logic.singers.indexOf(singer)), y: STUMP + 1.4, z: -0.3 };
  }

  protected sync(dt: number, logic: VogelLogic): void {
    const now = logic.clock.time;
    for (const pool of this.arrows.values()) pool.releaseAll();
    this.notes?.releaseAll();
    const { compared, melody, solving, sounding } = logic;
    const sing = (tone: Tone, key: number, x: number, y: number, z: number, size: number) => {
      const node = this.arrows.get(tone)?.acquire(key);
      node?.position.set(x, y, z);
      if (node) node.rotation.z = TURN[tone];
      node?.scaling.setAll(size);
    };
    for (const [tone, node] of this.calls) {
      const on = sounding?.cuckoo === true && sounding.tone === tone;
      node.setEnabled(on);
      node.position.set(NEST.x - 1.9, NEST.y + 0.5, SIGN.z);
      node.rotation.z = TURN[tone];
      node.scaling.setAll(1.2);
    }
    if (sounding && !sounding.cuckoo) sing(sounding.tone, 0, SIGN.x, SIGN.y, SIGN.z, 1.7);
    // Beim Vergleichen singt der Vogel den Ton noch einmal, darunter steht, was jeder sang.
    const last = solving && compared > 0 ? melody[compared - 1] : undefined;
    if (last) sing(last, 0, SIGN.x, SIGN.y, SIGN.z, 1.7);
    const beat = (on: boolean) => (on ? 0.12 : Math.sin(now * 3) * 0.03);
    this.bird?.scaling.setAll(1 + beat(sounding?.cuckoo === false || last !== undefined));
    this.cuckoo?.scaling.setAll(0.85 + beat(sounding?.cuckoo === true));
    for (const [index, singer] of logic.singers.entries()) {
      const x = this.seat(index);
      const own = last ? singer.sung[compared - 1] : undefined;
      const silent = singer.right < compared - 1;
      if (own && !silent) sing(own, singer.slot, x, STUMP + 3, -0.3, 0.8);
      if (logic.rounds.phase === 'fragen') {
        for (let n = 0; n < singer.sung.length; n++) {
          const row = n >> 2;
          const node = this.notes?.acquire(singer.slot * 10 + n);
          node?.position.set(x + ((n % 4) - 1.5) * 0.5, STUMP + 2.6 + row * 0.75, -0.2);
        }
      }
      const figure = this.figures.get(singer.slot);
      const hop = own && !silent && singer.right === compared ? 0.2 : 0;
      figure?.place(x, 0, Math.PI, STUMP + hop);
      figure?.show({ stunned: singer.plucked, moving: false }, dt, this.over);
    }
    this.syncCat(logic, dt, now);
  }

  /** Die Katze schleicht vorn hin und her und springt zur schlechtesten Stimme. */
  private syncCat(logic: VogelLogic, dt: number, now: number): void {
    const { cat } = this;
    if (!cat) return;
    const prey = logic.solving ? logic.singers.findIndex(({ plucked }) => plucked) : -1;
    const goal = prey >= 0 ? this.seat(prey) - 1.3 : Math.sin(now * 0.45) * 5.4;
    const right = prey >= 0 || Math.cos(now * 0.45) > 0;
    const ease = this.ctx?.testMode || dt === 0 ? 1 : Math.min(1, dt * (prey >= 0 ? 9 : 4));
    cat.position.x += (goal - cat.position.x) * ease;
    cat.position.y = prey >= 0 ? 0.6 : Math.abs(Math.sin(now * 5)) * 0.06;
    cat.position.z = -1.7;
    cat.rotation.y = right ? 0 : Math.PI;
  }
}

export const vogelMelodie: Sdk.MinigameModule = {
  info: INFO,
  create: () => new VogelMelodie(),
};
