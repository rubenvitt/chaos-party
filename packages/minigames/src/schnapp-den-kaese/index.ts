/**
 * Schnapp den Käse (MG-045) – Ansicht: je Slot Mausefalle (Requisit `mausefalle`, längs zur Figur)
 * mit klappendem Bügel (Requisit `mausefalle-buegel` an einem Gelenk-Knoten) und Käsestapel
 * (Requisit `kaese`), dazu die Figur mit Pfote.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, type Zone } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  SLOT_COLOR,
  SlotFigure,
  buildArena,
  buildProp,
  createCamera,
  placeProp,
  type MinigameStage,
  type PropPart,
  type StageProp,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { KaeseBot } from './bot.ts';
import { SCHNAPP_DEN_KAESE_INFO as INFO } from './info.ts';
import { KAESE_RULES, KaeseLogic, type KaeseEvent, type Trap } from './logic.ts';

const ARENA = arenaLayout({ form: 'eigenbereiche', zoneHalf: 1.5, gap: 0.6 });
const SNAP_S = 0.08;
/** Falle in Spielgröße: ≈ 1,6 m lang (Modell 0,8 m). */
const TRAP_SCALE = 2;
/** Gelenk des Bügels auf der Falle (an den Federn) und Mitte des Bügel-Modells davor. */
const HINGE = { y: 0.08, z: 0.02 } as const;
const BAR = { y: -0.015, z: 0.18 } as const;
/** Käse: Höhe je Scheibe als Anteil der Modellhöhe (0,2 m), voller Stapel ≈ 0,9 m hoch. */
const SLICE_Y = 0.22;
const STATUS = { schnapp: '', gezwickt: 'gezwickt!', leer: 'zu spät' } as const;
const FX: Record<KaeseEvent['type'], readonly [Sdk.SoundId, number, Sdk.VfxId | null]> = {
  land: ['tick', 0.3, null],
  twitch: ['bump', 0.5, null],
  reach: ['whoosh', 0.4, null],
  schnapp: ['coin', 1, 'sparkle'],
  gezwickt: ['hit', 0.8, 'stars'],
  leer: ['bump', 0.8, 'impact'],
};

const PAW: readonly PropPart[] = [
  ['ball', [0.34], SLOT_COLOR, [], { finish: 'stoff', scale: [1, 0.7, 1.2] }],
];

type Station = Record<'trap' | 'bar' | 'paw', TransformNode> & {
  readonly cheese: StageProp;
  readonly zone: Zone;
  readonly figure: SlotFigure;
};

class SchnappDenKaese extends KitMinigame<KaeseLogic, KaeseEvent> {
  private readonly stations = new Map<Slot, Station>();

  constructor() {
    super(INFO, 'kaese', KaeseLogic, KaeseBot);
  }

  protected async build(stage: MinigameStage, _logic: KaeseLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', ARENA);
    await buildArena(stage, ARENA, { ort: 'kueche', players: ctx.players });
    for (const [index, player] of ctx.players.entries()) {
      const zone = ARENA.zones[index];
      if (zone) this.stations.set(player.slot, await this.createStation(stage, player, zone));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: KaeseLogic) {
    return input.type === 'press' && input.button === 'a' ? logic.grab(slot) : null;
  }

  protected override status(slot: Slot, logic: KaeseLogic) {
    const trap = logic.trap(slot);
    const last = trap?.last;
    if (last && logic.clock.time - last.at < 1.2) return STATUS[last.result] || `+${last.points}`;
    return trap?.phase === 'cheese' ? `${logic.slices(trap)} Scheiben` : undefined;
  }

  protected onEvent(event: KaeseEvent, fx: Sdk.MinigameFx): void {
    const station = this.stations.get(event.trap.slot);
    if (!station) return;
    const at = { x: station.zone.x - 0.4, y: 0.6, z: station.zone.z };
    const [sound, volume, burst] = FX[event.type];
    const pitch = event.type === 'schnapp' ? 0.8 + event.trap.grabbed / 20 : 1;
    fx.sound(sound, { volume, pitch });
    if (burst) fx.burst(burst, at);
    if (event.type === 'gezwickt') fx.shake(0.2);
  }

  protected sync(dt: number, logic: KaeseLogic): void {
    const now = logic.clock.time;
    for (const trap of logic.traps) {
      const station = this.stations.get(trap.slot);
      if (!station) continue;
      const cheese = trap.phase === 'cheese';
      const twitching = cheese && now - trap.twitchAt < 0.25;
      const hop = Math.abs(Math.sin((now - trap.twitchAt) * 25)) * 0.12;
      station.trap.position.y = twitching ? hop : 0;
      station.bar.rotation.x = twitching ? -0.35 : barAngle(trap, now);
      station.cheese.root.setEnabled(cheese);
      if (cheese) station.cheese.root.scaling.y = SLICE_Y * logic.slices(trap);
      const reach = cheese && trap.grabEnd !== null;
      const stunned = trap.phase === 'pinched';
      const started = (trap.grabEnd ?? 0) - KAESE_RULES.grabS;
      const p = stunned ? 1 : reach ? Math.min(1, (now - started) / KAESE_RULES.grabS) : 0;
      const { x, z } = station.zone;
      station.paw.position.set(x + 0.55 - p * 0.95, 0.85 - p * 0.45, z - p * 0.15);
      station.figure.show({ stunned, dashing: reach, moving: false }, dt, this.over);
    }
  }

  private async createStation(
    stage: MinigameStage,
    player: Sdk.MinigamePlayer,
    zone: Zone,
  ): Promise<Station> {
    const slot = player.slot;
    // Längs zur Figur: der Köder-Teil (−Z im Modell) zeigt zur Pfote (+X).
    const at = { x: zone.x - 0.6, z: zone.z, turn: -Math.PI / 2, scale: TRAP_SCALE };
    const trap = placeProp(stage, 'mausefalle', { role: 'mausefalle', key: slot, ...at }).root;
    await stage.pace();
    // Bügel: klappt am Gelenk (Federn in der Mitte) über die Oberseite auf die Wippe.
    const bar = stage.node('buegel', 'buegel', slot);
    bar.parent = trap;
    bar.position.set(0, HINGE.y, HINGE.z);
    placeProp(stage, 'mausefalle-buegel', { ...BAR, parent: bar });
    const onTrap = { parent: trap, y: 0.075, z: -0.2 };
    const cheese = placeProp(stage, 'kaese', { role: 'kaese', key: slot, ...onTrap });
    await stage.pace();
    const paw = buildProp(stage, 'pfote', PAW, slot, { slotColor: player.color });
    const figure = await SlotFigure.create(stage, player, { badgeHeight: 2.2 });
    figure.place(zone.x + 0.95, zone.z + 0.1, -Math.PI / 2);
    this.figures.set(slot, figure);
    return { zone, trap, bar, cheese, paw, figure };
  }
}

/** Bügel offen (0) oder zugeklappt (−π, über die Oberseite nach vorn). */
function barAngle(trap: Trap, now: number): number {
  const snapped =
    trap.phase === 'pinched' || (trap.phase === 'wait' && trap.last?.result === 'leer');
  return snapped && trap.last ? -Math.PI * Math.min(1, (now - trap.last.at) / SNAP_S) : 0;
}

export const schnappDenKaese: Sdk.MinigameModule = {
  info: INFO,
  create: () => new SchnappDenKaese(),
};
