/**
 * Goldfisch-Teich (MG-009) – Ansicht: Teich von oben. Jeder steht auf einem Steg (Requisit),
 * davor markiert ein Ring in Slot-Farbe die Fangzone. Der Kescher schwebt beim Ducken darüber und
 * klatscht beim Zuschnappen ins Wasser; Goldfische sind größer und leuchten.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, polar } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  SLOT_COLOR,
  SlotFigure,
  buildArena,
  buildParts,
  buildProp,
  createCamera,
  placeProp,
  type MinigameStage,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { TeichBot } from './bot.ts';
import { GOLDFISCH_TEICH_INFO as INFO } from './info.ts';
import { TEICH_RULES as R, TeichLogic, weight, type Angler, type TeichEvent } from './logic.ts';

const ARENA = arenaLayout({ form: 'rund', radius: R.radius + 1.6 });
const WATER = '#3b8fd1';
const LACK = { finish: 'lack', detail: 12 } as const;

const POND: readonly PropPart[] = [
  ['ring', [R.radius * 2 + 0.2, 0.5], '#b9a07a', [0, 0.02, 0], { finish: 'matt', detail: 48 }],
  ['cyl', [R.radius * 2, R.radius * 2, 0.06], WATER, [0, 0.03, 0], { finish: 'glanz', detail: 48 }],
  ['disc', [6.4], '#2f7fc0', [0, 0.07, 0], { detail: 40 }],
];
const fishParts = (body: string, fin: string, glow: number): readonly PropPart[] => [
  ['ball', [0.36, 0.24, 0.72], body, [0, 0, 0], { ...LACK, emissive: glow }],
  ['cyl', [0, 0.5, 0.36], fin, [0, 0, -0.46], { detail: 3, rot: [Math.PI / 2], emissive: glow }],
  ['ball', [0.09], '#1d1410', [-0.12, 0.08, 0.24], { detail: 6 }],
  ['ball', [0.09], '#1d1410', [0.12, 0.08, 0.24], { detail: 6 }],
];
const FISH = fishParts('#dfe9f2', '#9fb6c9', 0.05);
const GOLDEN = fishParts('#ff7a00', '#ffb000', 0.2);
const ZONE: readonly PropPart[] = [
  ['ring', [R.zoneRadius * 2, 0.12], SLOT_COLOR, [0, 0.12, 0], { emissive: 0.4, detail: 36 }],
];
/** Kescher von oben: Reif in Slot-Farbe, Netz, Stiel zum Steg (−Z). */
const NET: readonly PropPart[] = [
  ['ring', [R.zoneRadius * 1.9, 0.16], SLOT_COLOR, [], { finish: 'lack', detail: 32 }],
  ['disc', [R.zoneRadius * 1.8], '#ffffff', [0, 0.02, 0], { alpha: 0.4, detail: 32 }],
  ['box', [0.12, 0.12, 1.6], '#8a5a3c', [0, 0.05, -1.8], { finish: 'matt' }],
];
/** Punkte über der Fangzone: so viel hängt gerade im Netz (vier Lampen). */
const LAMP: readonly PropPart[] = [['ball', [0.24], '#ffe14d', [], { emissive: 0.8, detail: 8 }]];

interface Dock {
  readonly net: TransformNode;
  readonly lamps: readonly TransformNode[];
  readonly heading: number;
}

class GoldfischTeich extends KitMinigame<TeichLogic, TeichEvent> {
  private fish: TransformNode[] = [];
  private readonly docks = new Map<Slot, Dock>();

  constructor() {
    super(INFO, 'teich', TeichLogic, TeichBot);
  }

  protected async build(stage: MinigameStage, logic: TeichLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'draufsicht', ARENA, { zoom: 0.86 });
    await buildArena(stage, ARENA, { ort: 'teich', kulisse: true });
    buildParts(stage, stage.node('teich'), POND, 'teich', 0);
    await stage.pace();
    this.fish = logic.fish.map(({ id, golden }) =>
      golden
        ? buildProp(stage, 'goldfisch', GOLDEN, id, { scale: 1.3 })
        : buildProp(stage, 'fisch', FISH, id),
    );
    for (const player of ctx.players) {
      const who = logic.angler(player.slot);
      if (who) this.docks.set(player.slot, await this.buildDock(stage, player, who));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: TeichLogic): TeichEvent | null {
    if (input.type === 'press' && input.button === 'a') logic.duck(slot);
    return input.type === 'release' && input.button === 'a' ? logic.release(slot) : null;
  }

  protected override status(slot: Slot, logic: TeichLogic) {
    const who = logic.angler(slot);
    if (!who) return undefined;
    if (who.duckedAt !== null) return 'pssst …';
    return logic.clock.time < who.busyUntil ? 'holt Netz ein' : 'A halten!';
  }

  protected override banner(logic: TeichLogic) {
    return logic.clock.finale ? 'Gleich ist Feierabend!' : undefined;
  }

  protected onEvent(event: TeichEvent, fx: Sdk.MinigameFx): void {
    if (event.type === 'finale') {
      fx.sound('buzz');
      return;
    }
    const { zone } = event.who;
    const at = { x: zone.x, y: 0.4, z: zone.z };
    if (event.type === 'duck') {
      fx.sound('tick', { volume: 0.3 });
      return;
    }
    fx.sound('splash', { volume: 0.8 });
    fx.burst('splash', at, WATER);
    if (event.type === 'torn') {
      fx.sound('lose');
      fx.shake(0.2);
      return;
    }
    if (event.points > 0) fx.sound('coin', { pitch: 0.8 + event.points / 12 });
    if (event.points >= 6) fx.burst('sparkle', at);
  }

  protected sync(dt: number, logic: TeichLogic): void {
    const now = logic.clock.time;
    for (const fish of logic.fish) {
      const node = this.fish[fish.id];
      const away = fish.mood === 'weg';
      const idle = fish.mood === 'verweilt' ? Math.sin(now * 2 + fish.id) * 0.5 : 0;
      node?.setEnabled(!away);
      node?.position.set(fish.x, 0.16, fish.z);
      if (node) node.rotation.y = fish.heading + idle + Math.sin(now * 11 + fish.id) * 0.15;
    }
    for (const who of logic.anglers) this.syncDock(who, logic, now, dt);
  }

  private syncDock(who: Angler, logic: TeichLogic, now: number, dt: number): void {
    const dock = this.docks.get(who.slot);
    const figure = this.figures.get(who.slot);
    if (!dock) return;
    const ducked = who.duckedAt !== null && !this.over;
    const snapped = now < who.busyUntil;
    // Geduckt: Figur gestaucht; nach dem Fang springt sie kurz auf.
    if (figure) figure.root.scaling.y = ducked ? 0.6 : 1;
    figure?.show({ stunned: false, dashing: snapped, moving: false }, dt, this.over);
    dock.net.position.set(who.zone.x, snapped ? 0.2 : ducked ? 1.1 : 2, who.zone.z);
    const load = ducked ? weight(logic.inReach(who)) : 0;
    for (const [index, lamp] of dock.lamps.entries()) {
      lamp.setEnabled(index < load);
      // Zu schwer: Alle Lampen zittern, das Netz würde reißen.
      lamp.position.y = 2.3 + (load > R.netHolds ? Math.sin(now * 40 + index) * 0.15 : 0);
    }
  }

  private async buildDock(
    stage: MinigameStage,
    player: Sdk.MinigamePlayer,
    who: Angler,
  ): Promise<Dock> {
    const { slot, color: slotColor } = player;
    const { dock, zone } = who;
    const heading = Math.atan2(-dock.x, -dock.z);
    // Der Steg ist entlang x lang: um eine Vierteldrehung zeigt er zur Teichmitte.
    const turn = heading + Math.PI / 2;
    placeProp(stage, 'steg', { ...dock, turn, scale: 1.5 });
    buildProp(stage, 'fangzone', ZONE, slot, { ...zone, slotColor });
    const net = buildProp(stage, 'fangnetz', NET, slot, { ...zone, slotColor, turn: heading });
    const lamps = Array.from({ length: R.netHolds }, (_, n) => {
      const side = polar(-heading, (n - (R.netHolds - 1) / 2) * 0.36);
      const at = { x: dock.x + side.x, z: dock.z + side.z };
      return buildProp(stage, 'netzlampe', LAMP, `${slot}-${n}`, { ...at, hidden: true });
    });
    const figure = await SlotFigure.create(stage, player, { badgeHeight: 2.1 });
    figure.place(dock.x, dock.z, heading, 0.82);
    this.figures.set(slot, figure);
    return { net, lamps, heading };
  }
}

export const goldfischTeich: Sdk.MinigameModule = {
  info: INFO,
  create: () => new GoldfischTeich(),
};
