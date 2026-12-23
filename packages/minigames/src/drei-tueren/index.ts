/**
 * Drei Türen (MG-111) – Ansicht: Gartenbühne mit drei Türen, feste Kamera von vorn. Über jeder
 * Tür ein Schild mit Münzen (Wert der Runde, gold in der letzten Runde). Während der Wahl zeigt
 * nur ein Haken über der Figur, **dass** jemand gewählt hat – nie wohin. Beim Aufdecken springen
 * alle zu ihrer Tür; nur wer allein steht, öffnet sie. Die Figuren bleiben bis zum nächsten
 * Aufdecken dort stehen (sichtbarer Verlauf zum Lesen der Gewohnheiten). Logik in `logic.ts`.
 */
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, type Point } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  STATE_COLOR,
  SlotFigure,
  buildArena,
  buildParts,
  buildProp,
  createCamera,
  placeProp,
  type MinigameStage,
  type PropPart,
  type StageProp,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, MinigameSecret, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { DoorBot } from './bot.ts';
import { DREI_TUEREN_INFO as INFO } from './info.ts';
import { DOOR_RULES, DoorLogic, type DoorEvent, type RoundRecord } from './logic.ts';

const ARENA = arenaLayout({ form: 'eckig', halfX: 5.2, halfZ: 3.2 });
const DOOR_X = [-3.3, 0, 3.3] as const;
const DOOR_Z = 1.8;
const COLORS = ['#c2410c', '#7048e8', '#2b8a3e'] as const;
/** Rahmenfarbe der letzten Runde. */
const FINAL = '#5f3dc4';
const COINS = 9;
const HOP_S = 0.6;

/** Requisiten in Spielgröße: Tür ≈ 1,7 × 3 m (Modell 1,3 × 2,29 m), Schild ≈ 1,7 m. */
const SCALE = { tuer: 1.3, schild: 3.6 } as const;
/** Türblatt im Modell (Meter): halbe Breite, Unter- und Oberkante. */
const LEAF_SIZE = { half: 0.51, bottom: 0.08, top: 2.16 } as const;
/** Mitte des Münzrasters auf dem Schild (Welt). */
const SIGN_Y = 3.95;
/** Offene Tür: dunkle Öffnung statt Türblatt. */
const DOORWAY = '#2b2118';

const WOOD = '#8a5a3c';
const MATT = { finish: 'matt' } as const;
/** Eigene Grundkörper (Welt-Maße): aufschwingendes Türblatt mit Angel rechts, dunkle Öffnung. */
const LEAF: readonly PropPart[] = [
  ['box', [1.33, 2.7, 0.08], STATE_COLOR, [-0.665, 1.45, 0], { finish: 'lack' }],
  ['ball', [0.14], '#ffd43b', [-1.2, 1.43, -0.08], { finish: 'metall' }],
];
const OPENING: readonly PropPart[] = [['box', [1.33, 2.7, 0.02], DOORWAY, [0, 1.35, 0], MATT]];
/** Rahmen hinter dem Schild: Holz, in der letzten Runde lila. */
const FRAME: readonly PropPart[] = [['box', [1.86, 1.9, 0.06], WOOD, [0, 0, 0], MATT]];
const COIN: readonly PropPart[] = [
  ['cyl', [0.28, 0.28, 0.06], '#f2c94c', [0, 0, 0], { emissive: 0.25, rot: [1.571] }],
];
const CHECK: readonly PropPart[] = [
  ['box', [0.1, 0.22, 0.06], '#2f9e44', [-0.08, -0.05, 0], { emissive: 0.3, rot: [0, 0, 0.7] }],
  ['box', [0.1, 0.42, 0.06], '#2f9e44', [0.08, 0.04, 0], { emissive: 0.3, rot: [0, 0, -0.5] }],
];

interface Seat {
  readonly check: TransformNode;
  readonly home: Point;
  from: Point;
  to: Point;
}

class DreiTueren extends KitMinigame<DoorLogic, DoorEvent> {
  private revealedAt = -10;
  private readonly doors: DoorView[] = [];
  private readonly seats = new Map<Slot, Seat>();

  constructor() {
    super(INFO, 'tueren', DoorLogic, DoorBot);
  }

  protected async build(stage: MinigameStage, _logic: DoorLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', ARENA, {
      position: { x: 0, y: 7, z: -11.5 },
      target: { x: 0, y: 2.5, z: 0.6 },
    });
    await buildArena(stage, ARENA, { ort: 'garten' });
    for (const door of DOOR_X.keys()) {
      this.doors.push(createDoor(stage, door));
      await stage.pace();
    }
    for (const [index, player] of ctx.players.entries()) {
      const home = { x: -3.6 + index * 2.4, z: -1.6 };
      this.figures.set(player.slot, await SlotFigure.create(stage, player, { badgeHeight: 2.3 }));
      const check = buildProp(stage, 'haken', CHECK, player.slot);
      this.seats.set(player.slot, { check, home, from: home, to: home });
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: DoorLogic): DoorEvent | null {
    if (input.type === 'move') logic.aim(slot, input.x, input.y);
    if (input.type === 'pick') return logic.choose(slot, input.option);
    return input.type === 'press' && input.button === 'a' ? logic.choose(slot) : null;
  }

  protected override status(slot: Slot, logic: DoorLogic) {
    if (logic.open) return logic.hasChosen(slot) ? 'gewählt ✓' : undefined;
    const last = logic.history.at(-1);
    if (!last) return undefined;
    if (last.choices.get(slot) === null) return 'zu spät';
    const coins = last.payouts.get(slot) ?? 0;
    return coins > 0 ? `+${coins} allein!` : 'Gedränge';
  }

  protected override banner(logic: DoorLogic) {
    if (!logic.open) return undefined;
    if (logic.final) return 'Letzte Runde: doppelt!';
    return `Runde ${logic.round + 1}/${DOOR_RULES.rounds}: wählt!`;
  }

  /** CHAOS-242: eigene Tür nur am eigenen Controller (Host zeigt nur den Haken). */
  getSecret(slot: Slot): MinigameSecret | null {
    return this.running ? (this.logic?.secretOf(slot) ?? null) : null;
  }

  protected onEvent(event: DoorEvent, fx: Sdk.MinigameFx, logic: DoorLogic): void {
    if (event.type === 'round') fx.sound(logic.final ? 'buzz' : 'tick');
    else if (event.type === 'chosen') fx.sound('pop', { volume: 0.4 });
    else {
      this.revealedAt = logic.clock.time;
      fx.sound('whoosh');
      this.sendToDoors(event.record);
      for (const [door, count] of event.record.crowd.entries()) {
        const at = { x: DOOR_X[door] ?? 0, y: 1.5, z: DOOR_Z - 0.5 };
        if (count === 1) {
          fx.sound('coin', { pitch: 0.9 + (event.record.values[door] ?? 0) / 30 });
          fx.burst('confetti', at);
        } else if (count > 1) {
          fx.sound('bump');
          fx.burst('dust', at);
        }
      }
    }
  }

  /** Alle springen zu ihrer Tür, mehrere nebeneinander; wer nicht gewählt hat, geht heim. */
  private sendToDoors({ choices, crowd }: RoundRecord): void {
    const queue = [0, 0, 0];
    for (const [slot, door] of choices) {
      const seat = this.seats.get(slot);
      const at = this.figures.get(slot)?.root.position;
      if (!seat || !at) continue;
      seat.from = { x: at.x, z: at.z };
      seat.to = seat.home;
      if (door === null) continue;
      const place = queue[door] ?? 0;
      queue[door] = place + 1;
      const x = DOOR_X[door] + (place - ((crowd[door] ?? 1) - 1) / 2) * 0.9;
      seat.to = { x, z: DOOR_Z - 1.2 };
    }
  }

  protected sync(dt: number, logic: DoorLogic, stage: MinigameStage): void {
    const since = logic.clock.time - this.revealedAt;
    const last = logic.history.at(-1);
    const crowd = last?.crowd ?? [0, 0, 0];
    const factor = logic.final ? DOOR_RULES.finalFactor : 1;
    const wood = stage.material(logic.final ? FINAL : WOOD, MATT);
    for (const [door, view] of this.doors.entries()) {
      const open = !logic.open && crowd[door] === 1 ? Math.min(1, since / 0.3) : 0;
      // Das Türblatt des Modells kann nicht aufgehen: Davor liegt dann eine dunkle Öffnung,
      // und ein eigenes Blatt in Türfarbe schwingt zur Kamera (zum Öffnenden) auf.
      view.leaf.setEnabled(open > 0);
      view.leaf.rotation.y = -open * 1.6;
      view.opening.setEnabled(open > 0);
      view.door.tint('zustand', open > 0 ? DOORWAY : view.color);
      for (const mesh of view.frame) mesh.material = wood;
      const coins = (logic.values[door] ?? 0) / factor;
      for (const [n, coin] of view.coins.entries()) coin.setEnabled(n < coins);
    }
    const t = Math.min(1, since / HOP_S);
    const hop = t < 1 ? Math.sin(t * Math.PI) * 0.8 : 0;
    for (const [slot, { check, from, to }] of this.seats) {
      const x = from.x + (to.x - from.x) * t;
      const z = from.z + (to.z - from.z) * t;
      check.position.set(x + 0.5, 2.6 + hop, z);
      check.setEnabled(logic.open && logic.hasChosen(slot));
      const door = last?.choices.get(slot) ?? null;
      const crowded = !logic.open && door !== null && (crowd[door] ?? 0) > 1;
      const figure = this.figures.get(slot);
      figure?.place(x, z, Math.PI, hop);
      figure?.show({ stunned: crowded && t >= 1, dashing: t < 1, moving: false }, dt, this.over);
    }
  }
}

interface DoorView {
  readonly color: string;
  readonly door: StageProp;
  readonly leaf: TransformNode;
  readonly opening: TransformNode;
  readonly frame: readonly AbstractMesh[];
  readonly coins: readonly TransformNode[];
}

/** Eine Tür mit eigenem Blatt, dunkler Öffnung, Schild vor dem Rahmen und Münzraster. */
function createDoor(stage: MinigameStage, key: number): DoorView {
  const x = DOOR_X[key] ?? 0;
  const color = COLORS[key] ?? DOORWAY;
  const z = DOOR_Z;
  const front = { role: 'tuer', key, x, z, turn: Math.PI, scale: SCALE.tuer };
  const bottom = LEAF_SIZE.bottom * SCALE.tuer - 0.1;
  const hinge = { x: x + LEAF_SIZE.half * SCALE.tuer, y: bottom, z: z - 0.1, stateColor: color };
  const sign = { role: 'tuerschild', key, x, z, turn: Math.PI, scale: SCALE.schild };
  // Vorderseite (+Z im Modell) zur Kamera; der Knauf sitzt dann links, die Angel rechts.
  const door = placeProp(stage, 'tuer', { ...front, stateColor: color });
  placeProp(stage, 'tuerschild', { ...sign, y: SIGN_Y - (0.47 * SCALE.schild) / 2 });
  const frame = stage.node('rahmen');
  frame.position.set(x, SIGN_Y, z + 0.08);
  buildParts(stage, frame, FRAME, 'rahmen', key);
  const coins = Array.from({ length: COINS }, (_, n) => {
    const at = { x: x + ((n % 3) - 1) * 0.34, y: SIGN_Y + 0.34 - Math.floor(n / 3) * 0.34 };
    const front = z - 0.04 * SCALE.schild - 0.06;
    return buildProp(stage, 'muenze', COIN, key * 10 + n, { ...at, z: front });
  });
  return {
    color,
    door,
    leaf: buildProp(stage, 'tuerblatt', LEAF, key, hinge),
    opening: buildProp(stage, 'oeffnung', OPENING, key, { x, y: bottom, z: z - 0.08 }),
    frame: frame.getChildMeshes(),
    coins,
  };
}

export const dreiTueren: Sdk.MinigameModule = {
  info: INFO,
  create: () => new DreiTueren(),
};
