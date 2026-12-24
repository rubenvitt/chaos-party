/**
 * Wer fehlt? (MG-095) – Ansicht: Puppenbühne mit Vorhang, davor vier Podeste mit den Tieren zur
 * Wahl, angeordnet wie die Stickrichtungen. Gewähltes zeigt der Bildschirm erst beim Auflösen, der
 * eigene Controller sofort.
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
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, MinigameSecret, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { FehltBot } from './bot.ts';
import { WER_FEHLT_INFO as INFO } from './info.ts';
import { FehltLogic, type FehltEvent, type Guess } from './logic.ts';

const ROOM = arenaLayout({ form: 'eckig', halfX: 7, halfZ: 4.6 });
const LACK = { finish: 'lack', detail: 14 } as const;
const MATT = { finish: 'matt', detail: 12 } as const;
const UP = Math.PI / 2;
const STAGE = { y: 1.5, z: 3.2, gap: 1.72 } as const;
/** Auf der Bühne sind die Tiere etwas größer, sie sitzen weiter weg. */
const BIG = 1.2;
/** Podeste in der Mitte: oben, rechts, unten, links. */
const PADS = [
  { x: 0, z: 0.5 },
  { x: 2.1, z: -1.3 },
  { x: 0, z: -3.1 },
  { x: -2.1, z: -1.3 },
] as const;
const SEATS = [
  { x: -5.6, z: -0.6 },
  { x: 5.6, z: -0.6 },
  { x: -4.7, z: -3.3 },
  { x: 4.7, z: -3.3 },
] as const;

const THEATRE: readonly PropPart[] = [
  ['box', [13, STAGE.y, 2.4], '#a8602c', [0, STAGE.y / 2, STAGE.z], MATT],
  ['box', [13.2, 0.16, 2.6], '#e9b872', [0, STAGE.y, STAGE.z], MATT],
  ['box', [13, 3.4, 0.2], '#3b2a5c', [0, STAGE.y + 1.7, STAGE.z + 1.2], MATT],
  ['box', [13.6, 0.6, 0.5], '#ffd43b', [0, STAGE.y + 3.2, STAGE.z - 1], LACK],
  ['box', [0.5, 5, 0.5], '#ffd43b', [-6.7, 2.4, STAGE.z - 1], LACK],
  ['box', [0.5, 5, 0.5], '#ffd43b', [6.7, 2.4, STAGE.z - 1], LACK],
];
/** Vorhang mit Ursprung oben, er wird nach unten lang gezogen. */
const CURTAIN: readonly PropPart[] = Array.from({ length: 13 }, (_, n): PropPart => {
  return ['cyl', [1, 1.06, 3], n % 2 ? '#c2183b' : '#e0233d', [n - 6, -1.5, 0], MATT];
});
const PAD: readonly PropPart[] = [
  ['cyl', [1.75, 1.95, 0.4], '#ffffff', [0, 0.22, 0], { ...LACK, detail: 24 }],
  ['ring', [1.8, 0.14], '#4dabf7', [0, 0.42, 0], { ...LACK, detail: 24 }],
];
/** Pfeil zwischen den Podesten: So muss der Stick zeigen. */
const COMPASS: readonly PropPart[] = [0, 1, 2, 3].flatMap((n): PropPart[] => {
  const turn = n * UP;
  const [x, z] = [Math.sin(turn), Math.cos(turn)];
  return [
    [
      'cyl',
      [0, 0.5, 0.36],
      '#4dabf7',
      [x * 0.62, 0.12, z * 0.62],
      { ...LACK, detail: 3, rot: [UP, turn] },
    ],
  ];
});

const eyes = (y: number, z: number, x = 0.2): readonly PropPart[] => [
  ['ball', [0.14], '#1d1410', [-x, y, z], LACK],
  ['ball', [0.14], '#1d1410', [x, y, z], LACK],
];
const torso = (body: string, belly: string): readonly PropPart[] => [
  ['ball', [0.95, 0.9, 0.8], body, [0, 0.42, 0], MATT],
  ['ball', [0.62, 0.62, 0.3], belly, [0, 0.42, -0.3], MATT],
  ['ball', [0.9, 0.82, 0.78], body, [0, 1.08, 0], MATT],
];
/** Sitzende Stofftiere, Gesicht nach vorn (−z), so in der Reihenfolge von `ANIMALS`. */
const TOYS: readonly (readonly PropPart[])[] = [
  // Bär
  [
    ...torso('#8a5a2e', '#d9a566'),
    ['ball', [0.34], '#8a5a2e', [-0.36, 1.46, 0], MATT],
    ['ball', [0.34], '#8a5a2e', [0.36, 1.46, 0], MATT],
    ['ball', [0.4, 0.3, 0.24], '#d9a566', [0, 0.98, -0.36], MATT],
    ...eyes(1.2, -0.36),
  ],
  // Hase
  [
    ...torso('#f3f0ea', '#ffd6e0'),
    ['ball', [0.24, 0.95, 0.2], '#f3f0ea', [-0.22, 1.8, 0], MATT],
    ['ball', [0.24, 0.95, 0.2], '#f3f0ea', [0.22, 1.8, 0], MATT],
    ['ball', [0.16], '#ff6b9a', [0, 1.02, -0.4], LACK],
    ...eyes(1.2, -0.36),
  ],
  // Frosch
  [
    ...torso('#37b24d', '#c8f0a0'),
    ['ball', [0.36], '#ffffff', [-0.26, 1.5, -0.12], LACK],
    ['ball', [0.36], '#ffffff', [0.26, 1.5, -0.12], LACK],
    ['box', [0.5, 0.05, 0.06], '#1d1410', [0, 0.98, -0.4], MATT],
    ...eyes(1.52, -0.28, 0.26),
  ],
  // Schwein
  [
    ...torso('#ff9ebb', '#ffc9d9'),
    ['cyl', [0.36, 0.36, 0.2], '#e8668f', [0, 1.02, -0.44], { ...LACK, rot: [UP] }],
    ['cyl', [0, 0.32, 0.32], '#e8668f', [-0.34, 1.5, 0], { ...MATT, detail: 4 }],
    ['cyl', [0, 0.32, 0.32], '#e8668f', [0.34, 1.5, 0], { ...MATT, detail: 4 }],
    ...eyes(1.24, -0.36),
  ],
  // Pinguin
  [
    ...torso('#22303f', '#ffffff'),
    ['ball', [0.6, 0.56, 0.3], '#ffffff', [0, 1.04, -0.28], MATT],
    ['cyl', [0, 0.24, 0.34], '#ff9f1c', [0, 1, -0.52], { ...LACK, detail: 4, rot: [-UP] }],
    ['ball', [0.2, 0.66, 0.4], '#22303f', [-0.52, 0.5, 0], MATT],
    ['ball', [0.2, 0.66, 0.4], '#22303f', [0.52, 0.5, 0], MATT],
    ...eyes(1.18, -0.42, 0.15),
  ],
  // Elefant
  [
    ...torso('#7f9bb3', '#a9c1d4'),
    ['ball', [0.62, 0.72, 0.14], '#7f9bb3', [-0.6, 1.14, 0.05], MATT],
    ['ball', [0.62, 0.72, 0.14], '#7f9bb3', [0.6, 1.14, 0.05], MATT],
    ['cyl', [0.24, 0.16, 0.7], '#7f9bb3', [0, 0.8, -0.5], { ...MATT, rot: [0.35] }],
    ...eyes(1.24, -0.36),
  ],
  // Fuchs
  [
    ...torso('#ff7a1c', '#ffffff'),
    ['cyl', [0, 0.38, 0.5], '#ff7a1c', [-0.3, 1.56, 0], { ...MATT, detail: 4 }],
    ['cyl', [0, 0.38, 0.5], '#ff7a1c', [0.3, 1.56, 0], { ...MATT, detail: 4 }],
    ['cyl', [0, 0.4, 0.42], '#ffffff', [0, 0.98, -0.44], { ...MATT, rot: [-UP] }],
    ['ball', [0.13], '#1d1410', [0, 0.98, -0.66], LACK],
    ...eyes(1.22, -0.36),
  ],
  // Küken
  [
    ...torso('#ffd43b', '#fff0a8'),
    ['cyl', [0, 0.24, 0.26], '#ff7a1c', [0, 1.02, -0.48], { ...LACK, detail: 4, rot: [-UP] }],
    ['ball', [0.12, 0.34, 0.12], '#ffb01c', [0, 1.6, 0], MATT],
    ['ball', [0.3, 0.42, 0.5], '#ffb01c', [-0.5, 0.48, 0], MATT],
    ['ball', [0.3, 0.42, 0.5], '#ffb01c', [0.5, 0.48, 0], MATT],
    ...eyes(1.2, -0.36),
  ],
];
const HATS: readonly (readonly PropPart[])[] = [
  [
    ['cyl', [0, 0.72, 0.85], '#be4bdb', [0, 0.42, 0], LACK],
    ['ball', [0.24], '#ffffff', [0, 0.88, 0], LACK],
  ],
  [
    ['cyl', [1.15, 1.15, 0.08], '#1d1410', [0, 0.04, 0], LACK],
    ['cyl', [0.72, 0.66, 0.62], '#1d1410', [0, 0.36, 0], LACK],
    ['cyl', [0.74, 0.74, 0.14], '#e0233d', [0, 0.14, 0], LACK],
  ],
  [
    ['ball', [0.95, 0.6, 0.95], '#1c7ed6', [0, 0.08, 0], LACK],
    ['box', [1, 0.07, 0.18], '#ffd43b', [0, 0.46, 0], LACK],
  ],
];

class WerFehlt extends KitMinigame<FehltLogic, FehltEvent> {
  private readonly toys: NodePool<TransformNode>[] = [];
  private readonly hats: NodePool<TransformNode>[] = [];
  private curtain: TransformNode | null = null;

  constructor() {
    super(INFO, 'fehlt', FehltLogic, FehltBot);
  }

  protected async build(stage: MinigameStage, _logic: FehltLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', ROOM, { zoom: 0.8, targetY: 1.9 });
    await buildArena(stage, ROOM, { ort: 'spielzimmer' });
    buildProp(stage, 'buehne', THEATRE, 0);
    this.curtain = buildProp(stage, 'vorhang', CURTAIN, 0, { y: STAGE.y + 3.1, z: STAGE.z - 0.95 });
    buildProp(stage, 'windrose', COMPASS, 0, { x: 0, z: -1.3 });
    for (const [n, pad] of PADS.entries()) buildProp(stage, 'podest', PAD, n, pad);
    for (const parts of TOYS) {
      await stage.pace();
      this.toys.push(await propPool(stage, 'tier', parts, 2));
    }
    for (const parts of HATS) this.hats.push(await propPool(stage, 'hut', parts, 3));
    for (const player of ctx.players) {
      this.figures.set(player.slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: FehltLogic): FehltEvent | null {
    if (input.type === 'move') logic.aim(slot, input.x, input.y);
    if (input.type === 'pick') return logic.choose(slot, input.option);
    return input.type === 'press' && input.button === 'a' ? logic.choose(slot) : null;
  }

  /** Eigene Wahl nur am eigenen Controller, der Bildschirm zeigt nur den Haken. */
  getSecret(slot: Slot): MinigameSecret | null {
    return this.running ? (this.logic?.secretOf(slot) ?? null) : null;
  }

  protected override status(slot: Slot, logic: FehltLogic) {
    const { phase } = logic.rounds;
    if (phase === 'fragen') return logic.hasChosen(slot) ? 'gewählt ✓' : undefined;
    const guess = logic.guesses.find((entry) => entry.slot === slot);
    if (phase !== 'loesen' || !guess) return undefined;
    return guess.right ? `+${guess.gain}` : guess.shown === null ? 'zu spät' : 'daneben';
  }

  protected override banner(logic: FehltLogic) {
    if (logic.rounds.phase === 'zeigen') {
      return logic.factor > 1
        ? `Wer ist da? Zählt ${logic.factor === 2 ? 'doppelt' : 'dreifach'}!`
        : 'Wer ist alles da?';
    }
    return logic.asking ? `Wer fehlt? ${logic.worth} Punkte!` : undefined;
  }

  protected onEvent(event: FehltEvent, fx: Sdk.MinigameFx): void {
    if (event.type === 'phase') {
      if (event.phase === 'zeigen') fx.sound('pop');
      else if (event.phase === 'fragen') fx.sound('whoosh');
      return;
    }
    if (event.type === 'chosen') {
      fx.sound('tick', { volume: 0.4 });
      return;
    }
    const { right, slot } = event.guess;
    const at = this.figures.get(slot)?.root.position;
    fx.sound(right ? 'score' : 'bump', { volume: 0.4 });
    fx.burst(right ? 'confetti' : 'smoke', { x: at?.x ?? 0, y: 1.5, z: at?.z ?? 0 });
  }

  protected sync(dt: number, logic: FehltLogic): void {
    for (const pool of [...this.toys, ...this.hats]) pool.releaseAll();
    const { phase } = logic.rounds;
    const now = logic.clock.time;
    const showing = phase === 'zeigen';
    const solving = phase === 'loesen' || phase === 'ende';
    this.curtain?.scaling.set(1, Math.max(0.12, logic.curtain), 1);
    const row = showing ? logic.before : logic.after;
    const missingAt = solving ? row.length : -1;
    const seats = solving ? [...row, logic.missing] : row;
    // Hinter dem geschlossenen Vorhang steht niemand, der etwas verraten könnte.
    if (logic.curtain < 1) {
      for (const [n, animal] of seats.entries()) {
        const x = (n - (seats.length - 1) / 2) * STAGE.gap;
        const back = n === missingAt ? Math.abs(Math.sin(now * 6)) * 0.5 : 0;
        const toy = this.toys[animal]?.acquire(0);
        toy?.position.set(x, STAGE.y + 0.1 + back, STAGE.z - 0.2);
        toy?.scaling.setAll(BIG);
        if (toy) toy.rotation.z = Math.sin(now * 2 + n) * 0.05;
        if (showing || n === missingAt) continue;
        const hat = this.hats[n % 3]?.acquire(n);
        // Hasenohren sind lang, der Hut sitzt trotzdem auf dem Kopf.
        hat?.position.set(x, STAGE.y + 0.1 + 1.42 * BIG, STAGE.z - 0.25);
        hat?.scaling.setAll(BIG);
      }
    }
    for (const [n, animal] of (logic.asking || solving ? logic.options : []).entries()) {
      const pad = PADS[n as 0 | 1 | 2 | 3];
      const right = solving && animal === logic.missing;
      const toy = this.toys[animal]?.acquire(1);
      toy?.position.set(pad.x, 0.42 + (right ? Math.abs(Math.sin(now * 6)) * 0.3 : 0), pad.z);
      toy?.scaling.setAll(1);
      if (toy) toy.rotation.z = 0;
    }
    for (const [index, guess] of logic.guesses.entries()) this.syncGuess(guess, index, solving, dt);
  }

  /** Beim Auflösen laufen alle zu dem Tier, das sie gewählt haben. */
  private syncGuess(guess: Guess, index: number, solving: boolean, dt: number): void {
    const seat = SEATS[index as 0 | 1 | 2 | 3];
    const figure = this.figures.get(guess.slot);
    if (!figure) return;
    const pad = solving && guess.shown !== null ? PADS[guess.shown] : null;
    const angle = (index * Math.PI) / 2 + Math.PI / 4;
    const goal = pad
      ? { x: pad.x + Math.sin(angle) * 1.3, z: pad.z + Math.cos(angle) * 1.1 }
      : seat;
    const { x, z } = figure.root.position;
    const first = x === 0 && z === 0;
    const ease = first || this.ctx?.testMode || dt === 0 ? 1 : Math.min(1, dt * 7);
    const gap = Math.hypot(goal.x - x, goal.z - z);
    const moving = !first && gap > 0.15;
    const to = moving ? goal : { x: pad?.x ?? 0, z: pad?.z ?? STAGE.z };
    const from = moving ? { x, z } : goal;
    const heading = Math.atan2(to.x - from.x, to.z - from.z);
    figure.place(x + (goal.x - x) * ease, z + (goal.z - z) * ease, heading);
    const sad = solving && !moving && !guess.right;
    figure.show({ stunned: sad, moving }, dt, this.over);
  }
}

export const werFehlt: Sdk.MinigameModule = {
  info: INFO,
  create: () => new WerFehlt(),
};
