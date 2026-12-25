/**
 * MG-200 Cheese! (CHAOS-113): Der Fotograf hebt viermal die Kamera, zweimal täuscht er nur an.
 * Ein Lächeln hält nur kurz und wird schnell zur Grimasse: Es zählt, wie frisch es beim Blitz
 * ist. Vorausschauen statt reagieren – das Blitzlicht lädt sichtbar auf. Rein.
 */
import {
  gaussian,
  reactionSample,
  type BotAction,
  type BotProfile,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';
import { BaseMicro, PRESS_A } from './base.ts';
import { perSlot, type MicroDefinition, type MicroGame, type MicroInfo } from './micro.ts';

export const CHEESE_INFO: MicroInfo = {
  id: 'cheese',
  sketch: 'MG-200',
  title: 'Cheese!',
  word: 'LÄCHELN!',
  icon: '📸',
  durationMs: 7_000,
  controls: { joystick: null, a: 'Lächeln', b: null },
};

export const CHEESE_RULES = {
  flashes: 2,
  fakes: 2,
  /** Pause mit gesenkter Kamera vor jedem Heben. */
  downS: 0.4,
  /** Das längste Heben dauert höchstens so viel Mal so lang wie das kürzeste. */
  upSpread: 1.5,
  /** Der letzte Blitz kommt kurz vor Schluss. */
  lastAt: 6.7,
  /** So lange lädt das Blitzlicht sichtbar auf (nur wenn es wirklich blitzt). */
  chargeS: 0.65,
  /** So lange hält ein Lächeln, danach ist das Gesicht müde. */
  smileS: 0.75,
  tiredS: 0.45,
} as const;

export interface CameraRaise {
  readonly upAt: number;
  /** Blitz bzw. Kamera wieder runter. */
  readonly endAt: number;
  readonly flash: boolean;
}

interface Face {
  smileAt: number;
  smileUntil: number;
  /** Bis dahin geht kein neues Lächeln; Drücken macht es schlimmer. */
  tiredUntil: number;
  points: number;
  photos: number;
}

export class CheeseGame extends BaseMicro {
  readonly raises: readonly CameraRaise[];
  readonly faces: Map<Slot, Face>;
  private shot = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng) {
    super(CHEESE_INFO, slots);
    this.raises = drawRaises(rng);
    this.faces = perSlot(slots, () => ({
      smileAt: -1,
      smileUntil: -1,
      tiredUntil: 0,
      points: 0,
      photos: 0,
    }));
  }

  /** Die Kamera ist gerade oben: dieses Heben, sonst `undefined`. */
  get raise(): CameraRaise | undefined {
    return this.raises.find(({ upAt, endAt }) => this.time >= upAt && this.time < endAt);
  }

  /** Ladung des Blitzlichts 0–1. */
  get charge(): number {
    const raise = this.raise;
    if (!raise?.flash) return 0;
    return Math.max(0, 1 - (raise.endAt - this.time) / CHEESE_RULES.chargeS);
  }

  /** Hat es in den letzten 0,2 s geblitzt? */
  get flashing(): boolean {
    return this.raises.some(
      ({ endAt, flash }) => flash && this.time >= endAt && this.time < endAt + 0.2,
    );
  }

  smiling(slot: Slot): boolean {
    return this.time < (this.faces.get(slot)?.smileUntil ?? -1);
  }

  press(slot: Slot, button: 'a' | 'b'): void {
    const face = this.faces.get(slot);
    if (button !== 'a' || !face || this.finished || this.smiling(slot)) return;
    if (this.time < face.tiredUntil) {
      face.tiredUntil = this.time + CHEESE_RULES.tiredS;
      return;
    }
    face.smileAt = this.time;
    face.smileUntil = this.time + CHEESE_RULES.smileS;
    face.tiredUntil = face.smileUntil + CHEESE_RULES.tiredS;
  }

  protected override advance(): void {
    const raise = this.raises[this.shot];
    if (!raise || this.time < raise.endAt) return;
    this.shot++;
    if (!raise.flash) return;
    for (const [slot, face] of this.faces) {
      if (!this.smiling(slot)) continue;
      const age = (this.time - face.smileAt) / CHEESE_RULES.smileS;
      face.points += 100 - Math.round(age * 70);
      face.photos++;
    }
  }

  done(): boolean {
    return false;
  }

  scores() {
    return this.slots.map((slot) => ({ slot, score: this.faces.get(slot)?.points ?? 0 }));
  }

  status(slot: Slot): string | undefined {
    if (this.smiling(slot)) return 'Cheese!';
    const photos = this.faces.get(slot)?.photos ?? 0;
    return photos > 0 ? `${String(photos)}× im Bild` : undefined;
  }
}

/** Reihenfolge gemischt, aber zum Schluss blitzt es immer. */
function drawRaises(rng: MinigameRng): CameraRaise[] {
  const { flashes, fakes, downS, upSpread, lastAt } = CHEESE_RULES;
  const kinds: boolean[] = [];
  let left: { flash: number; fake: number } = { flash: flashes - 1, fake: fakes };
  while (left.flash + left.fake > 0) {
    const flash = rng.int(1, left.flash + left.fake) <= left.flash;
    kinds.push(flash);
    left = flash ? { ...left, flash: left.flash - 1 } : { ...left, fake: left.fake - 1 };
  }
  kinds.push(true);
  const weights = kinds.map(() => 1 + rng.next() * (upSpread - 1));
  const perWeight =
    (lastAt - kinds.length * downS) / weights.reduce((sum, weight) => sum + weight, 0);
  let at = 0;
  return kinds.map((flash, index) => {
    const upAt = at + downS;
    at = upAt + (weights[index] ?? 1) * perWeight;
    return { upAt, endAt: at, flash };
  });
}

class CheeseBot {
  private planned = -1;
  private pressAt: number | null = null;

  constructor(
    private readonly slot: Slot,
    private readonly profile: BotProfile,
    private readonly rng: MinigameRng,
  ) {}

  act(game: MicroGame): BotAction | null {
    const cheese = game as CheeseGame;
    const raise = cheese.raise;
    if (raise && raise.upAt !== this.planned) {
      this.planned = raise.upAt;
      this.pressAt = this.plan(raise);
    }
    if (this.pressAt === null || cheese.time < this.pressAt || cheese.smiling(this.slot)) {
      return null;
    }
    this.pressAt = null;
    return PRESS_A;
  }

  private plan(raise: CameraRaise): number | null {
    const { reactionMs, timingSdMs, falseStart, lapse } = this.profile;
    const reaction = reactionSample(this.rng, reactionMs) / 1000;
    // Auf die Finte hereingefallen: lächelt, sobald die Kamera oben ist.
    if (this.rng.next() < falseStart * (raise.flash ? 0.4 : 1)) return raise.upAt + reaction;
    if (!raise.flash || this.rng.next() < lapse) return null;
    const sd = timingSdMs / 1000;
    const seen = raise.endAt - CHEESE_RULES.chargeS + reaction;
    return Math.max(seen, raise.endAt - 0.06 - 1.6 * sd + gaussian(this.rng) * sd);
  }
}

export const CHEESE: MicroDefinition<CheeseGame> = {
  info: CHEESE_INFO,
  create: (slots, rng) => new CheeseGame(slots, rng),
  bot: (slot, profile, rng) => new CheeseBot(slot, profile, rng),
};
