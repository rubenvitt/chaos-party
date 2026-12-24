/**
 * Knopfkante (MG-213) – Ansicht: ein Nähtisch von oben mit bunten Streifen. Vorn wandert der
 * Fingerhut, sein Pfeil wächst beim Ausholen. Auf jedem Knopf liegt das Zeichen seines Spielers.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  buildSlotPlate,
  createCamera,
  KitMinigame,
  type MinigameStage,
  NodePool,
  type PropPart,
  SLOT_COLOR,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { KnopfBot } from './bot.ts';
import { KNOPFKANTE_INFO as INFO } from './info.ts';
import { KNOPF_RULES as R, KnopfLogic, type Flicker, type KnopfEvent } from './logic.ts';

const HEIGHT = 0.9;
const DEPTH = (R.front - R.back) / 2;
const TABLE = arenaLayout({ form: 'insel', halfX: R.halfX, halfZ: DEPTH, height: HEIGHT });
/** Die Logik zählt nach vorn, die Kamera schaut nach hinten. */
const MIDDLE = (R.front + R.back) / 2;
const zOf = (z: number) => MIDDLE - z;
const SIDE = -1.9;
const MATT = { finish: 'matt', detail: 24 } as const;
const LACK = { finish: 'lack', detail: 24 } as const;

/** Streifen auf dem Tisch, hinten am kräftigsten, dazu Punkte für ihren Wert. */
const COLORS = ['#ff5f7a', '#ffb52e', '#9adf6b', '#8fd0ff'] as const;
const ZONES: readonly PropPart[] = R.zones.flatMap(({ to, points }, n): PropPart[] => {
  const from = n === 0 ? R.back : (R.zones[n - 1]?.to ?? 0);
  const deep = to - from - 0.06;
  const z = zOf((from + to) / 2);
  return [
    ['box', [R.halfX * 2 - 0.1, 0.04, deep], COLORS[n] ?? '#ffffff', [0, 0.01, z], MATT],
    ...Array.from({ length: points }, (_, dot): PropPart => {
      const x = -R.halfX + 0.4 + dot * 0.34;
      return ['cyl', [0.24, 0.24, 0.05], '#ffffff', [x, 0.02, z], { ...MATT, detail: 12 }];
    }),
  ];
});
const EDGE: readonly PropPart[] = [
  ['box', [R.halfX * 2, 0.1, 0.12], '#e0233d', [0, 0.02, zOf(R.back) - 0.04], LACK],
];
const BUTTON: readonly PropPart[] = [
  ['cyl', [R.radius * 2, R.radius * 1.9, 0.16], SLOT_COLOR, [0, 0.1, 0], LACK],
  ['ring', [R.radius * 1.75, 0.09], '#ffffff', [0, 0.18, 0], LACK],
];
const THIMBLE: readonly PropPart[] = [
  ['cyl', [0.42, 0.62, 0.62], '#c9ced6', [0, 0.32, 0], LACK],
  ['ring', [0.64, 0.12], SLOT_COLOR, [0, 0.1, 0], LACK],
];
/** Pfeil mit Länge 1, wächst mit der Kraft. */
const AIM: readonly PropPart[] = [
  ['box', [0.2, 0.05, 0.9], SLOT_COLOR, [0, 0, 0.45], { ...LACK, emissive: 0.5 }],
  [
    'cyl',
    [0, 0.56, 0.3],
    SLOT_COLOR,
    [0, 0, 0.95],
    { detail: 3, rot: [Math.PI / 2], emissive: 0.5 },
  ],
];

interface Stand extends Record<'thimble' | 'aim', TransformNode> {
  readonly buttons: NodePool<TransformNode>;
}

class Knopfkante extends KitMinigame<KnopfLogic, KnopfEvent> {
  private readonly stands = new Map<Slot, Stand>();

  constructor() {
    super(INFO, 'knopf', KnopfLogic, KnopfBot);
  }

  protected async build(stage: MinigameStage, _logic: KnopfLogic, ctx: Sdk.MinigameContext) {
    // Draufsicht, nach links versetzt: So liegt der Tisch rechts von der Punkteliste.
    const size = Math.max(TABLE.area.halfX, TABLE.area.halfZ);
    createCamera(stage, 'fest', TABLE, {
      position: { x: SIDE, y: HEIGHT + size * 2.56, z: -size * 0.74 },
      target: { x: SIDE, y: HEIGHT, z: 0 },
    });
    await buildArena(stage, TABLE, { ort: 'dachboden', kulisse: true });
    buildProp(stage, 'streifen', ZONES, 0, { y: HEIGHT + 0.03 });
    buildProp(stage, 'hinterkante', EDGE, 0, { y: HEIGHT });
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      await stage.pace();
      const buttons = new NodePool(() => {
        const key = `${slot}-${stage.count}`;
        const node = buildProp(stage, 'knopf', BUTTON, key, { slotColor });
        buildSlotPlate(
          stage,
          player,
          { parent: node, y: 0.21, radius: 0.25, flat: true, rim: false },
          key,
        );
        return node;
      });
      await buttons.warm(stage, R.buttons);
      this.stands.set(slot, {
        buttons,
        thimble: buildProp(stage, 'fingerhut', THIMBLE, slot, { slotColor }),
        aim: buildProp(stage, 'kraftpfeil', AIM, slot, { slotColor, hidden: true }),
      });
      const figure = await SlotFigure.create(stage, player, { badgeHeight: 1.7 });
      figure.root.scaling.scaleInPlace(0.62);
      this.figures.set(slot, figure);
    }
  }

  protected override scores(logic: KnopfLogic) {
    return logic.flickers.map(({ slot }) => ({ slot, score: logic.live(slot) }));
  }

  protected input(slot: Slot, input: MinigameInput, logic: KnopfLogic): KnopfEvent | null {
    if (input.type === 'press' && input.button === 'a') return logic.press(slot);
    if (input.type === 'release' && input.button === 'a') return logic.release(slot);
    return null;
  }

  protected override status(slot: Slot, logic: KnopfLogic) {
    const left = logic.flicker(slot)?.left ?? 0;
    if (logic.counted || left === 0) return undefined;
    return left === 1 ? 'letzter Knopf' : `noch ${left} Knöpfe`;
  }

  protected override banner(logic: KnopfLogic) {
    if (logic.counted) return 'So bleibt es liegen!';
    if (logic.round + 1 === R.rounds) return 'Letzte Runde zählt doppelt!';
    return logic.roundTime < 2 ? `Runde ${logic.round + 1}` : undefined;
  }

  protected onEvent(event: KnopfEvent, fx: Sdk.MinigameFx): void {
    if (!('button' in event) && !('flicker' in event)) {
      fx.sound(event.type === 'count' ? 'score' : 'go', { volume: 0.6 });
      return;
    }
    if ('flicker' in event) {
      fx.sound('tick', { volume: 0.25 });
      return;
    }
    const { button } = event;
    const at = { x: button.x, y: HEIGHT + 0.3, z: zOf(button.z) };
    const color = this.figures.get(button.slot)?.player.color;
    switch (event.type) {
      case 'flick': {
        fx.sound('pop', { volume: 0.5 });
        return;
      }
      case 'clack': {
        fx.sound('hit', { volume: Math.min(0.7, 0.2 + event.speed * 0.08), pitch: 1.5 });
        fx.burst('impact', at, color);
        return;
      }
      case 'fall': {
        fx.sound('fall', { volume: 0.4 });
      }
    }
  }

  protected sync(dt: number, logic: KnopfLogic): void {
    const now = logic.clock.time;
    for (const { buttons } of this.stands.values()) buttons.releaseAll();
    for (const button of logic.buttons) {
      const fallen = button.fellAt === null ? 0 : now - button.fellAt;
      if (fallen > 0.6) continue;
      const node = this.stands.get(button.slot)?.buttons.acquire(button.id);
      const { x, vx, vz } = button;
      node?.position.set(
        x + vx * fallen,
        HEIGHT + 0.04 - 6 * fallen ** 2,
        zOf(button.z + vz * fallen),
      );
      if (node) node.rotation.x = fallen * 5;
    }
    for (const flicker of logic.flickers) this.syncStand(flicker, logic, dt);
  }

  private syncStand(flicker: Flicker, logic: KnopfLogic, dt: number): void {
    const stand = this.stands.get(flicker.slot);
    if (!stand) return;
    const { x } = flicker;
    const z = zOf(R.startZ);
    const load = logic.charge(flicker);
    const charging = flicker.chargeAt !== null;
    const ready = charging || logic.mayFlick(flicker);
    stand.thimble.setEnabled(ready);
    stand.thimble.position.set(x, HEIGHT, z - load * 0.35);
    stand.aim.setEnabled(charging);
    stand.aim.position.set(x, HEIGHT + 0.12, z + 0.35);
    stand.aim.scaling.set(1, 1, 0.3 + load * 2.6);
    const figure = this.figures.get(flicker.slot);
    figure?.place(x, zOf(R.front) - 0.75, 0, 0);
    figure?.show({ stunned: false, dashing: charging, moving: !charging && ready }, dt, this.over);
  }
}

export const knopfkante: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Knopfkante(),
};
