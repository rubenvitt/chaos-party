/**
 * Kaktus-Darts (MG-065) – Ansicht: ein aufrechtes Rad mit fünfzehn Feldern in fünf Farben, jede
 * Farbe zeigt ihren Wert als Punkte. Jeder wirft von seiner Seite auf seinen festen Pfeil am Rand,
 * der Stachel bleibt in der Slot-Farbe stecken und dreht sich mit.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, flightShare, throwArc } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  buildSlotPlate,
  createCamera,
  KitMinigame,
  type MinigameStage,
  type PropPart,
  SLOT_COLOR,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { KaktusBot } from './bot.ts';
import { KAKTUS_DARTS_INFO as INFO } from './info.ts';
import { FIELDS, KAKTUS_RULES as R, KaktusLogic, type Darter, type KaktusEvent } from './logic.ts';

const FLOOR = arenaLayout({ form: 'rund', radius: 6.4 });
const HUB_Y = 4.5;
const RIM = 2.9;
const PIP_R = 1.75;
const MOST = Math.max(...R.values);
/** Bonbonfarben, die keiner Slot-Farbe gleichen. */
const ZONES = ['#ff9ecb', '#ffb066', '#7fe0d0', '#c3a4f5', '#f3efe0'] as const;
const MATT = { finish: 'matt', detail: 14 } as const;
const LACK = { finish: 'lack', detail: 22 } as const;
const TURN = Math.PI * 2;
/** Punkt auf dem Rad: Winkel gegen den Uhrzeigersinn, 0 = rechts. */
const onWheel = (angle: number, radius: number) =>
  [Math.cos(angle) * radius, Math.sin(angle) * radius] as const;

const WHEEL: readonly PropPart[] = [
  ['cyl', [7.2, 7.2, 0.4], '#3f8f4a', [0, 0, 0.35], { ...LACK, detail: 40, rot: [1.57] }],
  ['cyl', [2.3, 2.3, 0.5], '#2f7a3c', [0, 0, 0.2], { ...LACK, rot: [1.57] }],
  // Gesicht des Kaktus in der Nabe.
  ['ball', [0.36, 0.44, 0.2], '#ffffff', [-0.36, 0.2, -0.08], LACK],
  ['ball', [0.36, 0.44, 0.2], '#ffffff', [0.36, 0.2, -0.08], LACK],
  ['ball', [0.18], '#2b2426', [-0.32, 0.18, -0.18], LACK],
  ['ball', [0.18], '#2b2426', [0.32, 0.18, -0.18], LACK],
  ['box', [0.6, 0.12, 0.1], '#2b2426', [0, -0.4, -0.08], LACK],
  ...Array.from({ length: FIELDS }, (_, field): PropPart => {
    const [x, y] = onWheel(((field + 0.5) / FIELDS) * TURN, RIM);
    const color = ZONES[Math.floor(field / R.perZone)] ?? ZONES[0];
    return ['cyl', [1.12, 1.12, 0.14], color, [x, y, 0.08], { ...LACK, rot: [1.57] }];
  }),
];
const STAND: readonly PropPart[] = [
  ['box', [0.6, 4.4, 0.5], '#8a5a3c', [0, 2.1, 0.95], MATT],
  ['box', [3, 0.4, 1.8], '#6b4428', [0, 0.2, 0.9], MATT],
];
const PIP: readonly PropPart[] = [
  ['ball', [0.24], '#fff27a', [0, 0, 0], { ...LACK, detail: 8, emissive: 0.5 }],
];
/** Stachel; die Spitze liegt im Ursprung, der Schaft zeigt zum Betrachter. */
const SPIKE: readonly PropPart[] = [
  ['cyl', [0, 0.34, 0.7], SLOT_COLOR, [0, 0, -0.3], { ...LACK, rot: [1.57], emissive: 0.25 }],
  ['ball', [0.62, 0.62, 0.3], SLOT_COLOR, [0, 0, -0.62], { ...LACK, emissive: 0.25 }],
];
const POINTER: readonly PropPart[] = [
  ['cyl', [0, 0.9, 0.8], SLOT_COLOR, [0.4, 0, 0], { detail: 3, rot: [0, 0, 1.57], emissive: 0.6 }],
];
const CRATE: readonly PropPart[] = [
  ['box', [1.9, 4.1, 1.5], '#a8784a', [0, 2.05, 0], MATT],
  ['box', [2, 0.18, 1.6], '#6b4428', [0, 4.1, 0], MATT],
];

interface Seat {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly spikes: readonly TransformNode[];
  readonly flying: TransformNode;
}

class KaktusDarts extends KitMinigame<KaktusLogic, KaktusEvent> {
  private wheel: TransformNode | null = null;
  /** Wertpunkte je Farbe. */
  private readonly pips: TransformNode[][] = [];
  private readonly seats = new Map<Slot, Seat>();

  constructor() {
    super(INFO, 'kaktus', KaktusLogic, KaktusBot);
  }

  protected async build(stage: MinigameStage, logic: KaktusLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', FLOOR, {
      position: { x: 0, y: 5.4, z: -15.6 },
      target: { x: 0, y: 4, z: 0 },
    });
    await buildArena(stage, FLOOR, { ort: 'dachboden', kulisse: true });
    buildProp(stage, 'radstaender', STAND, 0);
    const wheel = (this.wheel = buildProp(stage, 'kaktusrad', WHEEL, 0, { y: HUB_Y }));
    for (let zone = 0; zone < R.zones; zone++) {
      await stage.pace();
      this.pips.push(
        Array.from({ length: MOST }, (_, n) =>
          buildProp(stage, 'wertpunkt', PIP, zone * 10 + n, { parent: wheel, hidden: true }),
        ),
      );
    }
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      const side = logic.darter(slot)?.side ?? 0;
      const [px, py] = onWheel(side, RIM + 0.95);
      const x = Math.sign(px) * 5.6;
      // Zu dritt und zu viert stehen zwei unten, vor den Podesten.
      const y = py > 0 ? 4.2 : 0;
      const z = py > 0 ? 0 : -2.4;
      await stage.pace();
      if (y > 0) buildProp(stage, 'podest', CRATE, slot, { x, z: 0.2 });
      const pointer = buildProp(stage, 'wurfmarke', POINTER, slot, {
        ...{ x: px, y: HUB_Y + py, z: -0.1, slotColor },
      });
      pointer.rotation.z = side;
      const [sx, sy] = onWheel(side, RIM + 2.25);
      buildSlotPlate(stage, player, { x: sx, y: HUB_Y + sy, z: -0.2 });
      this.seats.set(slot, {
        ...{ x, y, z },
        spikes: Array.from({ length: R.spikes }, (_, n) =>
          buildProp(stage, 'stachel', SPIKE, slot * 10 + n, {
            ...{ parent: wheel, slotColor, hidden: true },
          }),
        ),
        flying: buildProp(stage, 'wurfstachel', SPIKE, slot, { slotColor, hidden: true }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: KaktusLogic) {
    return input.type === 'press' && input.button === 'a' ? logic.throwSpike(slot) : null;
  }

  protected override status(slot: Slot, logic: KaktusLogic) {
    const who = logic.darter(slot);
    if (!who) return undefined;
    if (logic.clock.time < who.ouchUntil) return 'Aua!';
    return who.spikes === 0 ? 'fertig' : '▲'.repeat(who.spikes);
  }

  protected override banner({ phase, round }: KaktusLogic) {
    return phase === 'werfen' ? `Runde ${String(round)}` : 'Wertung!';
  }

  protected onEvent(event: KaktusEvent, fx: Sdk.MinigameFx, logic: KaktusLogic): void {
    const { field = 0, slot, type, zone = 0 } = event;
    const color = slot ? this.figures.get(slot)?.player.color : undefined;
    switch (type) {
      case 'throw': {
        fx.sound('whoosh', { volume: 0.35, pitch: 1.6 });
        return;
      }
      case 'stick': {
        fx.sound('hit', { volume: 0.5, pitch: 1.3 });
        fx.burst('sparkle', this.fieldSpot(field, logic), color);
        return;
      }
      case 'ouch': {
        const seat = slot && this.seats.get(slot);
        fx.sound('bump', { volume: 0.6, pitch: 1.4 });
        fx.burst(
          'impact',
          { x: seat ? seat.x : 0, y: (seat ? seat.y : 0) + 1, z: seat ? seat.z : 0 },
          color,
        );
        return;
      }
      case 'full':
      case 'round': {
        fx.sound(type === 'full' ? 'buzz' : 'go', { volume: 0.5 });
        return;
      }
      case 'zone': {
        fx.sound(slot ? 'coin' : 'tick', { pitch: 0.8 + zone * 0.12 });
        if (slot) fx.burst('confetti', this.fieldSpot(zone * R.perZone + 1, logic), color);
      }
    }
  }

  private fieldSpot(field: number, logic: KaktusLogic) {
    const [x, y] = onWheel(((field + 0.5) / FIELDS) * TURN + logic.angle, RIM);
    return { x, y: HUB_Y + y, z: -0.4 };
  }

  protected sync(dt: number, logic: KaktusLogic): void {
    const now = logic.clock.time;
    const { angle, phase, values, winners } = logic;
    if (this.wheel) this.wheel.rotation.z = angle;
    for (const [zone, pips] of this.pips.entries()) {
      const value = values[zone] ?? 0;
      // Während der Wertung hüpft die Farbe, die gerade dran ist.
      const active = phase === 'wertung' && winners.length - 1 === zone;
      for (const [n, pip] of pips.entries()) {
        pip.setEnabled(n < value);
        const width = Math.min(0.26, 1.15 / value);
        const at = ((zone + 0.5) / R.zones) * TURN + (n - (value - 1) / 2) * width;
        const [x, y] = onWheel(at, PIP_R + (n % 2) * 0.22);
        pip.position.set(x, y, 0.1);
        pip.scaling.setAll(active ? 1.5 + Math.sin(now * 20) * 0.3 : 1);
      }
    }
    for (const who of logic.darters) this.syncOne(who, now, dt, logic);
  }

  private syncOne(who: Darter, now: number, dt: number, logic: KaktusLogic): void {
    const { side, slot } = who;
    const seat = this.seats.get(slot);
    const figure = this.figures.get(slot);
    if (!seat || !figure) return;
    const fields = logic.owners.flatMap((owner, field) => (owner === slot ? [field] : []));
    for (const [n, spike] of seat.spikes.entries()) {
      const field = fields[n];
      spike.setEnabled(field !== undefined);
      if (field === undefined) continue;
      const [x, y] = onWheel(((field + 0.5) / FIELDS) * TURN, RIM);
      spike.position.set(x, y, 0);
    }
    const flight = logic.flights.list.find((other) => other.slot === slot);
    seat.flying.setEnabled(flight !== undefined);
    if (flight) {
      const [x, y] = onWheel(side, RIM);
      const from = { x: seat.x, y: seat.y + 1.1, z: seat.z - 0.9 };
      const at = throwArc(from, { x, y: HUB_Y + y, z: 0 }, flightShare(flight, now), 0.3);
      seat.flying.position.set(at.x, at.y, at.z);
    }
    const hurt = now < who.ouchUntil;
    figure.place(seat.x, seat.z, this.over ? Math.PI : Math.PI + Math.sign(seat.x) * 0.7, seat.y);
    figure.show({ stunned: hurt, moving: false, dashing: flight !== undefined }, dt, this.over);
  }
}

export const kaktusDarts: Sdk.MinigameModule = {
  info: INFO,
  create: () => new KaktusDarts(),
};
