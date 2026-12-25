/**
 * Skateboard-Hund (MG-136) – Ansicht: vier Halfpipes nebeneinander, von vorn gesehen. Der Hund
 * steht im Flug aufrecht, wenn sein Brett gerade ist, und landet auf dem Absatz neben der Pipe.
 * Sein Mensch schaut von hinten zu. Logik in `logic.ts`.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  SLOT_COLOR,
  SlotFigure,
  buildArena,
  buildProp,
  createCamera,
  mergedPool,
  type MinigameStage,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { DogBot } from './bot.ts';
import { SKATEBOARD_HUND_INFO as INFO } from './info.ts';
import { DogLogic, PIPE_RULES as R, type Dog, type DogEvent } from './logic.ts';

const LANE = 3.9;
const PARK = arenaLayout({ form: 'bahnen', lanes: 4, laneWidth: LANE, length: 5 });
/** Halbkreis der Pipe und Absatz daneben. */
const BOW = 1.25;
const LEDGE = 0.55;
const LIFT = 0.12;
const MATT = { finish: 'matt', detail: 12 } as const;
const LACK = { finish: 'lack', detail: 14 } as const;

const STEPS = 11;
const PIPE: readonly PropPart[] = [
  ...Array.from({ length: STEPS }, (_, n): PropPart => {
    const a = ((n + 0.5) / STEPS) * Math.PI;
    const r = BOW + 0.09;
    const at = [-Math.cos(a) * r, BOW - Math.sin(a) * r, 0];
    const width = (Math.PI * BOW) / STEPS + 0.1;
    return ['box', [width, 0.16, 1.7], '#f4e3bd', at, { ...MATT, rot: [0, 0, a - Math.PI / 2] }];
  }),
  ...[-1, 1].map((side): PropPart => {
    const at = [side * (BOW + LEDGE / 2 + 0.02), BOW / 2, 0];
    return ['box', [LEDGE, BOW, 1.7], '#f4e3bd', at, MATT];
  }),
];
/** Kanten in Slot-Farbe: Dort wird abgesprungen. */
const EDGES: readonly PropPart[] = [-1, 1].map((side): PropPart => {
  const at = [side * (BOW + LEDGE / 2 + 0.02), BOW + 0.03, 0];
  return ['box', [LEDGE + 0.04, 0.08, 1.74], SLOT_COLOR, at, { ...LACK, emissive: 0.2 }];
});
/** Brett samt Hund, Ursprung unter den Rollen, Schnauze nach +x. */
const DOG: readonly PropPart[] = [
  ['box', [1.05, 0.08, 0.36], SLOT_COLOR, [0, 0.16, 0], LACK],
  ['cyl', [0.15, 0.15, 0.4], '#ffffff', [-0.34, 0.07, 0], { ...LACK, rot: [Math.PI / 2] }],
  ['cyl', [0.15, 0.15, 0.4], '#ffffff', [0.34, 0.07, 0], { ...LACK, rot: [Math.PI / 2] }],
  ['box', [0.16, 0.24, 0.3], '#b9772a', [-0.24, 0.3, 0], MATT],
  ['box', [0.16, 0.24, 0.3], '#b9772a', [0.22, 0.3, 0], MATT],
  ['ball', [0.78, 0.44, 0.42], '#c98b4f', [0, 0.55, 0], MATT],
  ['ball', [0.46, 0.44, 0.42], '#c98b4f', [0.4, 0.88, 0], MATT],
  ['ball', [0.3, 0.2, 0.24], '#fff3d6', [0.64, 0.8, 0], MATT],
  ['ball', [0.1], '#22222a', [0.78, 0.85, 0], LACK],
  ['ball', [0.5, 0.28, 0.48], SLOT_COLOR, [0.36, 1.05, 0], LACK],
  ['box', [0.16, 0.34, 0.08], '#8a5a3c', [0.26, 0.82, -0.23], MATT],
  ['box', [0.34, 0.1, 0.1], '#8a5a3c', [-0.46, 0.72, 0], { ...MATT, rot: [0, 0, -0.7] }],
];
/** Leuchtet auf dem Absatz, auf dem gleich gelandet wird. */
const MARK: readonly PropPart[] = [
  ['box', [LEDGE + 0.1, 0.05, 1.78], '#58d66a', [0, 0, 0], { ...LACK, emissive: 0.7 }],
];

class SkateboardHund extends KitMinigame<DogLogic, DogEvent> {
  private readonly dogs = new Map<Slot, TransformNode>();
  private readonly marks = new Map<Slot, TransformNode>();
  private readonly cheers = new Map<Slot, { text: string; until: number; happy: boolean }>();

  constructor() {
    super(INFO, 'skate', DogLogic, DogBot);
  }

  protected async build(stage: MinigameStage, logic: DogLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'seite', PARK, { zoom: 0.72, targetY: 2.3 });
    await buildArena(stage, PARK, { ort: 'spielzimmer', kulisse: true });
    const pipes = await mergedPool(stage, 'halfpipe', PIPE, ctx.players.length);
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      const x = this.laneX(slot, logic);
      await stage.pace();
      pipes.acquire(slot).position.set(x, 0.1, 0);
      buildProp(stage, 'kante', EDGES, slot, { x, y: 0.1, slotColor });
      this.dogs.set(slot, buildProp(stage, 'hund', DOG, slot, { slotColor }));
      this.marks.set(slot, buildProp(stage, 'landeplatz', MARK, slot, { x, hidden: true }));
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  private laneX(slot: Slot, logic: DogLogic): number {
    return (logic.slots.indexOf(slot) - (logic.slots.length - 1) / 2) * LANE;
  }

  protected input(slot: Slot, input: MinigameInput, logic: DogLogic): DogEvent | null {
    if (input.type === 'move') logic.steer(slot, input.x);
    return input.type === 'press' && input.button === 'a' ? logic.press(slot) : null;
  }

  protected override status(slot: Slot, logic: DogLogic) {
    const cheer = this.cheers.get(slot);
    if (cheer && logic.clock.time < cheer.until) return cheer.text;
    const flow = logic.dog(slot)?.flow ?? 0;
    return flow > 0 ? `Schwung ${flow} von ${R.maxFlow}` : undefined;
  }

  protected onEvent(event: DogEvent, fx: Sdk.MinigameFx, logic: DogLogic): void {
    const { slot } = event;
    const dog = logic.dog(slot);
    const x = this.laneX(slot, logic) + (dog?.side ?? 1) * (BOW + LEDGE / 2);
    const at = { x, y: BOW + 0.5, z: 0 };
    const say = (text: string, happy: boolean) =>
      this.cheers.set(slot, { text, until: logic.clock.time + 1.1, happy });
    if (event.type === 'jump') {
      fx.sound('whoosh', { volume: event.grade ? 0.6 : 0.25, pitch: event.grade ? 1.2 : 0.9 });
      if (event.grade === 'perfect') fx.burst('stars', at);
      if (event.grade) say(event.grade === 'perfect' ? 'genau richtig!' : 'guter Absprung', true);
    } else if (event.type === 'crash') {
      fx.sound('fall');
      fx.burst('impact', at);
      say('Bauchklatscher', false);
    } else {
      const { clean, points, turns } = event;
      fx.sound(turns > 0 ? 'score' : 'bump', {
        volume: turns > 0 ? 0.6 : 0.2,
        pitch: 0.9 + turns * 0.15,
      });
      if (clean && turns > 0) fx.burst(turns > 1 ? 'confetti' : 'sparkle', { ...at, y: BOW + 1.4 });
      if (points > 0) say(`+${points} Punkte`, clean);
    }
  }

  protected sync(dt: number, logic: DogLogic): void {
    for (const dog of logic.dogs) this.syncDog(dog, logic, dt);
  }

  private syncDog(dog: Dog, logic: DogLogic, dt: number): void {
    const { phase, side, slot } = dog;
    const lane = this.laneX(slot, logic);
    const share = logic.progress(dog);
    const node = this.dogs.get(slot);
    const ledge = side * (BOW + LEDGE / 2);
    // Bauchklatscher: Er liegt kopfüber auf dem Absatz.
    let [x, y, tilt] = [ledge, BOW + 0.75, Math.PI];
    if (phase === 'roll') {
      // Vom Absatz über die Kante in die Pipe und auf der anderen Seite wieder hoch.
      const a = share * Math.PI;
      const wall = Math.min(1, share * 9, (1 - share) * 9);
      const inner = BOW - Math.max(0, wall) * 0.02;
      x = side * Math.cos(a) * inner + side * (1 - wall) * (share < 0.5 ? 0.25 : -0.25);
      y = BOW - Math.sin(a) * inner;
      tilt = side * (Math.PI / 2 - a) * wall;
    } else if (phase === 'air') {
      const air = dog.until - dog.since;
      y = BOW + 4 * share * (1 - share) * (0.45 + air * 1.15);
      tilt = -dog.turned;
    }
    if (node) {
      // Im Flug dreht er sich um seine Mitte, nicht um die Rollen.
      const mid = phase === 'air' ? 0.55 : 0;
      node.position.set(lane + x + Math.sin(tilt) * mid, y + LIFT + mid - Math.cos(tilt) * mid, 0);
      node.rotation.z = tilt;
      // Er rollt von `side` weg, die Schnauze zeigt nach vorn.
      node.scaling.x = side > 0 ? -1 : 1;
    }
    const mark = this.marks.get(slot);
    mark?.setEnabled(phase === 'air' && !this.over);
    mark?.position.set(lane + ledge, BOW + 0.16, 0);
    const cheer = this.cheers.get(slot);
    const glad = Boolean(cheer?.happy) && logic.clock.time < (cheer?.until ?? 0);
    const figure = this.figures.get(slot);
    figure?.place(lane, 2.1, Math.PI, 0.1);
    figure?.show({ stunned: false, moving: false, dashing: glad }, dt, this.over);
  }
}

export const skateboardHund: Sdk.MinigameModule = {
  info: INFO,
  create: () => new SkateboardHund(),
};
