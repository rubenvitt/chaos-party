/**
 * MG-198 Butterseite (CHAOS-113): Drei Brote fallen nacheinander, und nach Murphys Gesetz will
 * jedes auf die Butter kippen. Mit dem Stick dagegenhalten; steht die Butter oben, haut die Katze
 * noch einmal dagegen. Punkte je Brot danach, wie gerade es landet. Rein.
 */
import { gaussian, type BotAction, type BotProfile } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';
import { BaseMicro, clamp1 } from './base.ts';
import { perSlot, type MicroDefinition, type MicroGame, type MicroInfo } from './micro.ts';

export const BUTTERSEITE_INFO: MicroInfo = {
  id: 'butterseite',
  sketch: 'MG-198',
  title: 'Butterseite',
  word: 'WENDEN!',
  icon: '🍞',
  durationMs: 7_000,
  controls: { joystick: 'Kippen', a: null, b: null },
};

export const BUTTERSEITE_RULES = {
  slices: 3,
  fallS: 1.8,
  /** So lange liegt das Brot danach, bevor das nächste kommt. */
  restS: 0.5,
  /** Murphy: zieht die Butter nach unten (rad/s² bei waagerechter Kante). */
  murphy: 5,
  turn: 17,
  damping: 2.6,
  /** Die Katze holt zu dieser Zeit im Fall aus (± `catSpan`) und gibt so viel Schwung. */
  catAt: 1.15,
  catSpan: 0.15,
  catKick: 3.2,
} as const;

export interface Slice {
  /** Drehung: 0 = Butter oben, ±π = Butter unten. Positiv = im Uhrzeigersinn. */
  angle: number;
  spin: number;
  landed: boolean;
  /** Hat die Katze dieses Brot getroffen? */
  catHit: boolean;
}

export class ButterseiteGame extends BaseMicro {
  readonly breads: Map<Slot, Slice>;
  private readonly points: Map<Slot, number>;
  private readonly last: Map<Slot, number>;
  /** Je Brot Startlage und Katze, für alle gleich. */
  private readonly plan: readonly {
    readonly angle: number;
    readonly catAt: number;
    readonly catDir: number;
  }[];
  index = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng) {
    super(BUTTERSEITE_INFO, slots);
    const { slices, catAt, catSpan } = BUTTERSEITE_RULES;
    const side = () => (rng.next() < 0.5 ? -1 : 1);
    this.plan = Array.from({ length: slices }, () => ({
      // Immer mit der Butter schon halb unten: Ohne Hilfe landet jedes Brot falsch herum.
      angle: side() * (1.7 + rng.next() * 1.1),
      catAt: catAt + (rng.next() * 2 - 1) * catSpan,
      catDir: side(),
    }));
    this.points = perSlot(slots, () => 0);
    this.last = perSlot(slots, () => 0);
    this.breads = perSlot(slots, () => this.freshSlice());
  }

  /** Zeit seit Beginn des laufenden Brots. */
  get sliceTime(): number {
    return this.time - this.index * (BUTTERSEITE_RULES.fallS + BUTTERSEITE_RULES.restS);
  }

  /** Fallhöhe 1 (oben) … 0 (gelandet). */
  get height(): number {
    return Math.max(0, 1 - this.sliceTime / BUTTERSEITE_RULES.fallS);
  }

  /** Holt die Katze gerade aus (0,35 s vorher zu sehen) oder schlägt sie zu? 0–1. */
  get pounce(): number {
    const until = (this.plan[this.index]?.catAt ?? Infinity) - this.sliceTime;
    if (until > 0.35 || until < -0.25) return 0;
    return until > 0 ? 1 - until / 0.35 : 1 + until / 0.25;
  }

  /** Von welcher Seite die Katze kommt: 1 = von links (schlägt im Uhrzeigersinn). */
  get catSide(): number {
    return this.plan[this.index]?.catDir ?? 1;
  }

  press(): void {
    // Kein Knopf: gekippt wird mit dem Stick.
  }

  protected override advance(dt: number): void {
    const rules = BUTTERSEITE_RULES;
    const plan = this.plan[this.index];
    if (!plan) return;
    if (this.sliceTime >= rules.fallS + rules.restS) {
      this.index++;
      if (this.index < rules.slices) {
        for (const slot of this.slots) this.breads.set(slot, this.freshSlice());
      }
      return;
    }
    const landing = this.sliceTime >= rules.fallS;
    for (const [slot, bread] of this.breads) {
      if (bread.landed) continue;
      const push = (this.sticks.get(slot)?.x ?? 0) * rules.turn;
      const pull = rules.murphy * Math.sin(bread.angle);
      bread.spin += (push + pull - bread.spin * rules.damping) * dt;
      // Die Katze will die Butter: Sie schlägt nur nach Broten, die sie oben sieht.
      const butter = Math.cos(bread.angle);
      if (this.sliceTime >= plan.catAt && this.sliceTime - dt < plan.catAt && butter > 0.2) {
        bread.spin += plan.catDir * rules.catKick;
        bread.catHit = true;
      }
      bread.angle += bread.spin * dt;
      if (!landing) continue;
      bread.landed = true;
      const score = Math.max(0, Math.round(100 * Math.cos(bread.angle)));
      this.last.set(slot, score);
      this.points.set(slot, (this.points.get(slot) ?? 0) + score);
    }
  }

  private freshSlice(): Slice {
    return {
      angle: this.plan[this.index]?.angle ?? Math.PI,
      spin: 0,
      landed: false,
      catHit: false,
    };
  }

  done(): boolean {
    return false;
  }

  scores() {
    return this.slots.map((slot) => ({ slot, score: this.points.get(slot) ?? 0 }));
  }

  status(slot: Slot): string | undefined {
    if (!this.breads.get(slot)?.landed) return undefined;
    const last = this.last.get(slot) ?? 0;
    return last > 0 ? `${String(last)} % lecker` : 'Butter unten!';
  }
}

class ButterseiteBot {
  private lookAt: number;
  private seen: Slice | null = null;
  private stick = 0;

  constructor(
    private readonly slot: Slot,
    private readonly profile: BotProfile,
    private readonly rng: MinigameRng,
  ) {
    this.lookAt = profile.reactionMs / 1000;
  }

  act(game: MicroGame): BotAction | null {
    const bread = (game as ButterseiteGame).breads.get(this.slot);
    if (!bread) return null;
    if (this.seen !== bread) {
      // Neues Brot: erst sehen, wie es liegt.
      this.seen = bread;
      this.lookAt = Math.max(this.lookAt, game.time + this.profile.reactionMs / 1500);
      this.stick = 0;
    }
    if (game.time >= this.lookAt) {
      this.lookAt = game.time + this.profile.reactionMs / 3500;
      const angle = Math.atan2(Math.sin(bread.angle), Math.cos(bread.angle));
      const wish = -(angle * 1.6 + bread.spin * 0.42);
      this.stick = clamp1(wish + gaussian(this.rng) * this.profile.aimNoise * 2.2);
      if (this.rng.next() < this.profile.lapse) this.lookAt += 0.25;
    }
    return { stick: { x: this.stick, y: 0 } };
  }
}

export const BUTTERSEITE: MicroDefinition<ButterseiteGame> = {
  info: BUTTERSEITE_INFO,
  create: (slots, rng) => new ButterseiteGame(slots, rng),
  bot: (slot, profile, rng) => new ButterseiteBot(slot, profile, rng),
};
