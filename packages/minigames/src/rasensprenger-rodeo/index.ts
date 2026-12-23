/**
 * Rasensprenger-Rodeo (MG-011) – Ansicht: Garten von oben. Je Sprenger ein Requisit
 * `rasensprenger` (dreht als Ganzes mit dem Strahl) mit Schlauch zur `schlauchtrommel` am Rand.
 * Vorwarnung = Reichweiten-Ring und wippende Düse (roter Zeiger in Strahlrichtung, Grundkörper),
 * der Strahl ist ein gedrehter, gestreckter Kasten, Nasse stehen in einer Pfütze.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, heartsText, polar } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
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
import { RodeoBot } from './bot.ts';
import { RASENSPRENGER_RODEO_INFO as INFO } from './info.ts';
import { RODEO_RULES, RodeoLogic, type RodeoEvent, type Sprinkler } from './logic.ts';

const ARENA = arenaLayout({ form: 'rund', radius: RODEO_RULES.radius });
const WATER = '#2a9df4';
const WET = { emissive: 0.45, alpha: 0.9 } as const;
const HOSE = { finish: 'matt', detail: 8 } as const;
/** Sprenger in Spielgröße: Fuß ≈ 1 m wie vorher, Arm ≈ 1,7 m (Modell 0,84 × 0,45 × 0,52 m). */
const SPRINKLER_SCALE = 2;
/** Schlauchtrommel ≈ 0,9 m breit (Modell 0,58 m), knapp außerhalb des Rasens. */
const REEL_SCALE = 1.6;
const REEL_RADIUS = RODEO_RULES.radius + 1.1;

/** Eigene Grundkörper: Zeiger, Strahl (Länge 1, gestreckt), Reichweite (Radius 1), Pfütze. */
const HEAD: readonly PropPart[] = [
  ['box', [0.6, 0.1, 0.16], '#e8574d', [0.3, 0.95, 0], { finish: 'lack' }],
];
const JET: readonly PropPart[] = [
  ['box', [1, 0.2, RODEO_RULES.jetHalfWidth * 2], WATER, [0.5, 0.55, 0], WET],
];
const RANGE: readonly PropPart[] = [
  ['ring', [2, 0.035], '#e8f7ff', [0, 0, 0], { emissive: 0.5, alpha: 0.5, detail: 64 }],
];
const PUDDLE: readonly PropPart[] = [
  ['cyl', [1.5, 1.5, 0.03], WATER, [0, 0, 0], { emissive: 0.3, alpha: 0.7 }],
];
const SOUNDS = { finale: 'buzz', warn: 'tick', spray: 'whoosh', reverse: 'pop' } as const;

class RasensprengerRodeo extends KitMinigame<RodeoLogic, RodeoEvent> {
  private readonly sprinklers: ReturnType<typeof createSprinkler>[] = [];
  private readonly puddles = new Map<Slot, TransformNode>();

  constructor() {
    super(INFO, 'rodeo', RodeoLogic, RodeoBot);
  }

  protected async build(stage: MinigameStage, logic: RodeoLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'draufsicht', ARENA);
    await buildArena(stage, ARENA, { ort: 'garten' });
    for (const sprinkler of logic.sprinklers) {
      this.sprinklers.push(createSprinkler(stage, sprinkler));
      await stage.pace();
      createReel(stage, sprinkler);
      await stage.pace();
    }
    for (const player of ctx.players) {
      const figure = await SlotFigure.create(stage, player, { ringRadius: 0.5 });
      this.figures.set(player.slot, figure);
      this.puddles.set(player.slot, buildProp(stage, 'pfuetze', PUDDLE, player.slot));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: RodeoLogic): null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    return null;
  }

  protected override status(slot: Slot, logic: RodeoLogic) {
    const runner = logic.runner(slot);
    if (!runner || runner.hearts <= 0) return 'raus';
    return (logic.isWet(runner) ? 'nass ' : '') + heartsText(runner);
  }

  protected override banner(logic: RodeoLogic) {
    return logic.clock.finale ? 'Alle Sprenger an!' : undefined;
  }

  protected onEvent(event: RodeoEvent, fx: Sdk.MinigameFx): void {
    if (event.type !== 'hit') {
      fx.sound(SOUNDS[event.type], { volume: 0.6 });
      return;
    }
    const { runner } = event;
    fx.sound(runner.hearts > 0 ? 'splash' : 'lose');
    fx.burst('splash', { x: runner.x, y: 1, z: runner.z }, WATER);
    fx.shake(0.15);
  }

  protected sync(dt: number, logic: RodeoLogic): void {
    const now = logic.clock.time;
    for (const sprinkler of logic.sprinklers) {
      const view = this.sprinklers[sprinkler.index];
      if (!view) continue;
      // Babylon dreht um y im Uhrzeigersinn: Winkel in x/z negativ übernehmen.
      view.head.rotation.y = view.jet.rotation.y = -sprinkler.angle;
      // Die Düse des Modells sitzt bei −X: um eine halbe Drehung versetzt, zeigt sie mit dem Strahl.
      view.body.rotation.y = Math.PI - sprinkler.angle;
      view.head.position.y = sprinkler.phase === 'warn' ? Math.abs(Math.sin(now * 18)) * 0.12 : 0;
      view.range.setEnabled(sprinkler.phase !== 'idle');
      view.range.scaling.set(sprinkler.reach, 1, sprinkler.reach);
      view.jet.setEnabled(sprinkler.phase === 'spray');
      view.jet.scaling.x = sprinkler.reach;
    }
    for (const runner of logic.runners) {
      const figure = this.figures.get(runner.slot);
      const puddle = this.puddles.get(runner.slot);
      const out = runner.hearts <= 0;
      puddle?.position.set(runner.x, 0.02, runner.z);
      puddle?.setEnabled(logic.isWet(runner) || out);
      figure?.place(runner.x, runner.z, runner.heading);
      if (out && !this.over) figure?.anim.play('sad');
      else {
        // Erste Hälfte der Schonzeit: hingefallen, danach rutscht die Figur weiter.
        const stunned = now < runner.safeUntil - RODEO_RULES.invulnerableS / 2;
        const moving = Math.hypot(runner.vx, runner.vz) > 0.5;
        figure?.show({ stunned, moving }, dt, this.over);
      }
    }
  }
}

function createSprinkler(stage: MinigameStage, { index: key, x, z }: Sprinkler) {
  const role = 'rasensprenger';
  return {
    body: placeProp(stage, role, { role, key, x, z, scale: SPRINKLER_SCALE }).root,
    // Düse: eigener Knoten (nicht unter dem Requisit), roter Zeiger zeigt die Strahlrichtung.
    head: buildProp(stage, 'duese', HEAD, key, { x, z }),
    jet: buildProp(stage, 'wasserstrahl', JET, key, { x, z }),
    range: buildProp(stage, 'reichweite', RANGE, key, { x, y: 0.04, z }),
  };
}

/** Schlauchtrommel am Rasenrand hinter dem Sprenger, Schlauch am Boden bis zum Sprenger. */
function createReel(stage: MinigameStage, { index: key, x, z }: Sprinkler): void {
  const out = Math.atan2(z, x);
  const reel = polar(out, REEL_RADIUS);
  const role = 'schlauchtrommel';
  // Vorderseite (+Z im Modell) zum Sprenger.
  placeProp(stage, role, { role, key, ...reel, turn: -out - Math.PI / 2, scale: REEL_SCALE });
  const length = Math.hypot(reel.x - x, reel.z - z);
  const at = [(reel.x + x) / 2, 0.04, (reel.z + z) / 2];
  const rot = [Math.PI / 2, -out + Math.PI / 2, 0];
  const hose: PropPart = ['cyl', [0.08, 0.08, length], '#3f8a32', at, { ...HOSE, rot }];
  buildParts(stage, stage.node('schlauch'), [hose], 'schlauch', key);
}

export const rasensprengerRodeo: Sdk.MinigameModule = {
  info: INFO,
  create: () => new RasensprengerRodeo(),
};
