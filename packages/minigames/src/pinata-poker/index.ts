/**
 * Piñata-Poker (MG-109) – Ansicht: beim Straßenfest schwingt ein Pappesel am Balken von Spieler zu
 * Spieler. Was bei den Treffern herausfiel, bleibt gut sichtbar vorn auf dem Pflaster liegen.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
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
import { PinataBot } from './bot.ts';
import { BEAM, buildCourtyard } from './hof.ts';
import { PINATA_POKER_INFO as INFO } from './info.ts';
import { PinataLogic, type Kid, type PinataEvent } from './logic.ts';

const LAWN = arenaLayout({ form: 'rund', radius: 6.2 });
const LANE = 3.3;
const BRANCH = BEAM;
/** So groß stehen die Figuren da: Gesichter soll man vom Sofa aus erkennen. */
const BIG = 1.5;
const MATT = { finish: 'matt', detail: 14 } as const;
const LACK = { finish: 'lack', detail: 14 } as const;
const UP = Math.PI / 2;

const ROPE: readonly PropPart[] = [['box', [0.08, 1, 0.08], '#e0c48a', [0, -0.5, 0], MATT]];
/** Pappesel mit bunten Streifen, Ursprung ist die Aufhängung am Rücken. */
const DONKEY: readonly PropPart[] = [
  ...['#ff5fa2', '#ffd43b', '#39b6ff', '#7bc043'].map((color, n): PropPart => {
    return ['box', [0.46, 1.05, 0.95], color, [(n - 1.5) * 0.46, -0.6, 0], MATT];
  }),
  ['box', [0.55, 1, 0.6], '#ff7a00', [-1.05, -0.1, 0], { ...MATT, rot: [0, 0, 0.35] }],
  ['box', [0.75, 0.5, 0.55], '#ff5fa2', [-1.45, 0.25, 0], MATT],
  ['box', [0.16, 0.5, 0.14], '#ff7a00', [-1.15, 0.65, -0.16], MATT],
  ['box', [0.16, 0.5, 0.14], '#ff7a00', [-1.15, 0.65, 0.16], MATT],
  ['ball', [0.17], '#1d1410', [-1.5, 0.35, -0.29], LACK],
  ...[-0.7, 0.7].map((x): PropPart => ['box', [0.32, 0.75, 0.7], '#ffd43b', [x, -1.4, 0], MATT]),
];
const CRACK: readonly PropPart[] = [
  ['box', [0.1, 0.6, 0.06], '#1d1410', [0, 0, 0], { ...MATT, rot: [0, 0, 0.5] }],
  ['box', [0.1, 0.5, 0.06], '#1d1410', [0.12, -0.42, 0], { ...MATT, rot: [0, 0, -0.5] }],
];
const CRACK_SPOTS = [-0.75, 0.55, -0.1, 0.95, -0.4] as const;
const CANDY: readonly PropPart[] = [
  ['ball', [0.48], '#ff3b8d', [0, 0.26, 0], LACK],
  ['cyl', [0.4, 0.06, 0.26], '#ffd43b', [-0.34, 0.26, 0], { ...LACK, rot: [0, 0, UP], detail: 5 }],
  ['cyl', [0.06, 0.4, 0.26], '#ffd43b', [0.34, 0.26, 0], { ...LACK, rot: [0, 0, UP], detail: 5 }],
];
const BEE: readonly PropPart[] = [
  ['ball', [0.62, 0.46, 0.46], '#ffcf33', [0, 0.28, 0], LACK],
  ['box', [0.1, 0.48, 0.48], '#1d1410', [0.05, 0.28, 0], MATT],
  ['box', [0.08, 0.42, 0.42], '#1d1410', [0.22, 0.28, 0], MATT],
  ['ball', [0.3, 0.36, 0.1], '#ffffff', [0, 0.6, 0.08], { ...LACK, alpha: 0.8 }],
];
const STICK: readonly PropPart[] = [
  ['cyl', [0.18, 0.14, 1.5], '#c98b4f', [0, 0.75, 0], MATT],
  ['cyl', [0.2, 0.2, 0.3], SLOT_COLOR, [0, 0.3, 0], LACK],
];
const ARROW: readonly PropPart[] = [
  ['cyl', [0.75, 0, 0.6], '#ffe14d', [0, 0, 0], { ...LACK, detail: 4, emissive: 0.5 }],
];
class PinataPoker extends KitMinigame<PinataLogic, PinataEvent> {
  private readonly spots = new Map<Slot, { x: number; stick: TransformNode }>();
  private readonly set3d = new Map<string, TransformNode>();
  private readonly cracks: TransformNode[] = [];
  private candy: NodePool<TransformNode> | null = null;
  private bees: NodePool<TransformNode> | null = null;

  constructor() {
    super(INFO, 'pinata', PinataLogic, PinataBot);
  }

  protected async build(stage: MinigameStage, _logic: PinataLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', LAWN, {
      position: { x: 0, y: 5, z: -13.6 },
      target: { x: 0, y: 3.5, z: 0 },
    });
    stage.backdrop({ halfX: 9, halfZ: 5, groundY: 0, surface: 'raum' });
    await buildCourtyard(stage);
    this.set3d.set('seil', buildProp(stage, 'seil', ROPE, 0, { y: BRANCH }));
    const donkey = buildProp(stage, 'pinata', DONKEY, 0);
    this.set3d.set('esel', donkey);
    for (const [n, x] of CRACK_SPOTS.entries()) {
      const at = { x, y: -0.4 - (n % 2) * 0.25, z: -0.5, parent: donkey, hidden: true };
      this.cracks.push(buildProp(stage, 'riss', CRACK, n, at));
    }
    this.set3d.set('pfeil', buildProp(stage, 'zielpfeil', ARROW, 0, { hidden: true }));
    this.candy = await propPool(stage, 'bonbon', CANDY, 10);
    this.bees = await propPool(stage, 'biene', BEE, 10);
    const count = ctx.players.length;
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      await stage.pace();
      const x = (index - (count - 1) / 2) * LANE;
      this.spots.set(slot, { x, stick: buildProp(stage, 'stock', STICK, slot, { slotColor }) });
      this.figures.set(
        slot,
        await SlotFigure.create(stage, player, { ringRadius: 0.6, scale: BIG }),
      );
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: PinataLogic): PinataEvent | null {
    return input.type === 'press' ? logic.hit(slot, input.button === 'a') : null;
  }

  protected override status(slot: Slot, logic: PinataLogic) {
    if (logic.target === slot) return 'du bist dran!';
    return logic.queue[0] === slot ? 'gleich du' : undefined;
  }

  protected override banner({ clock }: PinataLogic) {
    return clock.finale ? 'Endspurt, alles zählt doppelt!' : undefined;
  }

  protected onEvent(event: PinataEvent, fx: Sdk.MinigameFx): void {
    if (event.type === 'swing' || event.type === 'fresh') {
      fx.sound(event.type === 'swing' ? 'whoosh' : 'pop', { volume: 0.25 });
      return;
    }
    const { kid } = event;
    const at = { x: this.spots.get(kid.slot)?.x ?? 0, y: 3.6, z: -0.6 };
    if (event.type === 'miss') {
      fx.sound('tick', { volume: 0.2 });
      return;
    }
    if (event.type === 'hit') {
      fx.sound('hit', { volume: event.hard ? 0.8 : 0.35, pitch: event.hard ? 0.8 : 1.4 });
      fx.burst('impact', at, '#ffd43b');
      return;
    }
    const good = event.content === 'bonbons';
    fx.sound(good ? 'cheer' : 'buzz', { volume: 0.8 });
    fx.burst(good ? 'confetti' : 'smoke', at, good ? '#ff3b8d' : '#ffcf33');
    fx.shake(0.2);
    // Wer Glück hat, jubelt. Bei Bienen lachen die anderen, bei Bonbons gucken sie neidisch.
    for (const [slot, figure] of this.figures) {
      if (slot !== kid.slot) figure.react(good ? 'sad' : 'cheer', 2.2);
      else if (good) figure.react('cheer', 2.6);
    }
  }

  protected sync(dt: number, logic: PinataLogic): void {
    const now = logic.clock.time;
    const { pinata, target } = logic;
    const broken = pinata.damage >= pinata.strength;
    const goal = target === null ? 0 : (this.spots.get(target)?.x ?? 0);
    const share = Math.sin(Math.min(1, Math.max(0, logic.swing)) * Math.PI);
    const reach = goal * share;
    const drop = 3.1 - share * 0.5;
    const donkey = this.set3d.get('esel');
    const angle = Math.atan2(reach, drop);
    const kick = target !== null && !logic.inReach && share > 0.3 ? Math.sin(now * 30) * 0.12 : 0;
    donkey?.setEnabled(!broken);
    donkey?.position.set(reach, BRANCH - drop, 0);
    if (donkey) donkey.rotation.z = angle * 0.6 + kick;
    const rope = this.set3d.get('seil');
    if (rope) {
      rope.rotation.z = angle;
      rope.scaling.y = broken ? 1.2 : Math.hypot(reach, drop);
    }
    // Risse verraten, wie viel sie schon abbekommen hat.
    for (const [n, crack] of this.cracks.entries()) crack.setEnabled(pinata.damage >= (n + 1) * 2);
    const arrow = this.set3d.get('pfeil');
    arrow?.setEnabled(target !== null);
    arrow?.position.set(goal, 3.75 + Math.sin(now * 8) * 0.1, -0.4);
    this.syncHints(logic, now, broken);
    for (const kid of logic.kids) this.syncKid(kid, logic, now, dt);
  }

  private syncHints({ pinata, kids }: PinataLogic, now: number, broken: boolean): void {
    this.candy?.releaseAll();
    this.bees?.releaseAll();
    const pool = (content: string) => (content === 'bonbons' ? this.candy : this.bees);
    for (const [n, hint] of pinata.hints.entries()) {
      const row = Math.floor(n / 5);
      const node = pool(hint)?.acquire(n);
      const buzz = hint === 'bienen' ? Math.sin(now * 12 + n) * 0.08 + 0.1 : 0;
      node?.position.set(((n % 5) - 2) * 0.95, 0.08 + buzz, -3.3 - row * 0.95);
      node?.scaling.setAll(1.15);
    }
    if (!broken) return;
    const who = kids.reduce((a, b) => (b.didAt > a.didAt ? b : a));
    const x = this.spots.get(who.slot)?.x ?? 0;
    const age = Math.max(0, now - who.didAt);
    for (let n = 0; n < 7; n++) {
      const node = pool(pinata.content)?.acquire(50 + n);
      const turn = n * 0.9 + (pinata.content === 'bienen' ? now * 5 : 0);
      const fall = pinata.content === 'bienen' ? 2.8 : Math.max(0.1, 4.2 - age * age * 5);
      const wide = pinata.content === 'bienen' ? 0.9 : 0.5 + n * 0.12;
      node?.position.set(x + Math.cos(turn) * wide, fall, -0.7 + Math.sin(turn) * 0.5);
      node?.scaling.setAll(1);
    }
  }

  private syncKid(kid: Kid, logic: PinataLogic, now: number, dt: number): void {
    const spot = this.spots.get(kid.slot);
    if (!spot) return;
    const age = now - kid.didAt;
    const swing =
      age < 0.35 ? Math.sin((age / 0.35) * Math.PI) * (kid.did === 'hart' ? 1.7 : 0.8) : 0;
    const turn = logic.target === kid.slot;
    const figure = this.figures.get(kid.slot);
    figure?.place(spot.x, 0, Math.PI, turn ? 0 : -0.02);
    figure?.show(
      { stunned: now < kid.stungUntil, dashing: swing > 0.6, moving: false },
      dt,
      this.over,
    );
    spot.stick.position.set(spot.x + 0.95, 1.2, -0.45);
    spot.stick.scaling.setAll(BIG);
    spot.stick.rotation.z = -0.5 + swing + (turn ? Math.sin(now * 7) * 0.08 : 0);
  }
}

export const pinataPoker: Sdk.MinigameModule = {
  info: INFO,
  create: () => new PinataPoker(),
};
