/**
 * MG-199 Schleife binden (CHAOS-113): Rechtsherum kurbeln wickelt den rechten Schnürsenkel,
 * linksherum den linken. Beide sind verschieden lang; wer nach dem Ende weiterkurbelt, macht
 * einen Knoten. Rein.
 */
import {
  BotThumb,
  reactionSample,
  StickCrank,
  type BotAction,
  type BotProfile,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';
import { BaseMicro } from './base.ts';
import {
  perSlot,
  PHOTO_FINISH,
  type MicroDefinition,
  type MicroGame,
  type MicroInfo,
} from './micro.ts';

export const SCHLEIFE_INFO: MicroInfo = {
  id: 'schleife',
  sketch: 'MG-199',
  title: 'Schleife binden',
  word: 'KURBELN!',
  icon: '🎀',
  durationMs: 7_000,
  photoFinish: PHOTO_FINISH,
  controls: { joystick: 'Kurbeln', a: null, b: null },
};

export const SCHLEIFE_RULES = {
  /** Umdrehungen für beide Schnürsenkel zusammen; der kürzere braucht mindestens `shortest`. */
  turns: 6,
  shortest: 1.8,
  /** So weit darf man über das Ende hinauskurbeln, dann gibt es einen Knoten. */
  slack: 0.8,
  /** Knoten: so viel wickelt sich wieder ab, und so lange fummelt man. */
  knotLoss: 0.8,
  knotS: 0.5,
} as const;

export type LaceSide = 'left' | 'right';

export interface Shoe {
  readonly crank: StickCrank;
  left: number;
  right: number;
  /** Umdrehungen über das Ende hinaus. */
  over: number;
  /** Zuletzt gewickelte Seite. */
  side: LaceSide | null;
  knots: number;
  knotUntil: number;
  doneAt: number | null;
}

export class SchleifeGame extends BaseMicro {
  readonly shoes: Map<Slot, Shoe>;
  /** Länge je Seite in Umdrehungen, für alle gleich. */
  readonly need: Readonly<Record<LaceSide, number>>;

  constructor(slots: readonly Slot[], rng: MinigameRng) {
    super(SCHLEIFE_INFO, slots);
    const { turns, shortest } = SCHLEIFE_RULES;
    const short = shortest + rng.next() * 0.7;
    const long = turns - short;
    this.need = rng.next() < 0.5 ? { left: short, right: long } : { left: long, right: short };
    this.shoes = perSlot(slots, () => ({
      crank: new StickCrank(),
      left: 0,
      right: 0,
      over: 0,
      side: null,
      knots: 0,
      knotUntil: 0,
      doneAt: null,
    }));
  }

  override stick(slot: Slot, x: number, y: number): void {
    super.stick(slot, x, y);
    this.shoes.get(slot)?.crank.move(x, y);
  }

  press(): void {
    // Kein Knopf: gebunden wird mit Stick-Kreisen.
  }

  /** Wie weit ein Schnürsenkel gewickelt ist, 0–1. */
  progress(slot: Slot, side: LaceSide): number {
    return Math.min(1, (this.shoes.get(slot)?.[side] ?? 0) / this.need[side]);
  }

  knotted(slot: Slot): boolean {
    return this.time < (this.shoes.get(slot)?.knotUntil ?? 0);
  }

  protected override advance(dt: number): void {
    const rules = SCHLEIFE_RULES;
    for (const [slot, shoe] of this.shoes) {
      const turned = shoe.crank.step(dt);
      if (shoe.doneAt !== null || turned === 0 || this.knotted(slot)) continue;
      const side: LaceSide = turned > 0 ? 'right' : 'left';
      if (side !== shoe.side) {
        // Umgekehrt: Was über das Ende hinausging, gibt Schwung für den anderen Schnürsenkel.
        shoe[side] += shoe.over;
        shoe.over = 0;
        shoe.side = side;
      }
      const room = Math.max(0, this.need[side] - shoe[side]);
      const wound = Math.min(room, Math.abs(turned));
      shoe[side] += wound;
      if (wound > 0) shoe.over = 0;
      shoe.over += Math.abs(turned) - wound;
      if (this.progress(slot, 'left') >= 1 && this.progress(slot, 'right') >= 1) {
        shoe.doneAt = this.time;
      } else if (shoe.over > rules.slack) {
        shoe.over = 0;
        shoe.knots++;
        shoe.knotUntil = this.time + rules.knotS;
        shoe[side] = Math.max(0, shoe[side] - rules.knotLoss);
      }
    }
  }

  done(slot: Slot): boolean {
    return this.shoes.get(slot)?.doneAt != null;
  }

  scores() {
    return this.slots.map((slot) => {
      const shoe = this.shoes.get(slot);
      const score =
        shoe?.doneAt != null
          ? this.finishScore(shoe.doneAt)
          : Math.round(((shoe?.left ?? 0) + (shoe?.right ?? 0)) * 50);
      return { slot, score };
    });
  }

  status(slot: Slot): string | undefined {
    if (this.done(slot)) return 'gebunden!';
    if (this.knotted(slot)) return 'Knoten!';
    const [left, right] = [this.progress(slot, 'left') >= 1, this.progress(slot, 'right') >= 1];
    if (left || right) return 'andersrum!';
    return undefined;
  }
}

class SchleifeBot {
  private readonly thumb: BotThumb;
  private readonly speed: number;
  private side: LaceSide;
  private readonly startAt: number;
  private noticeAt: number | null = null;

  constructor(
    private readonly slot: Slot,
    private readonly profile: BotProfile,
    private readonly rng: MinigameRng,
  ) {
    this.thumb = new BotThumb(profile, rng);
    // Profi ≈ 2,3 Umdrehungen/s, Neuling ≈ 1,8; je Spiel etwas anders.
    this.speed = (2.6 - profile.reactionMs / 700) * (0.75 + rng.next() * 0.5);
    this.side = rng.next() < 0.5 ? 'left' : 'right';
    this.startAt = reactionSample(rng, profile.reactionMs) / 1000;
  }

  act(game: MicroGame): BotAction | null {
    const schleife = game as SchleifeGame;
    if (schleife.done(this.slot) || schleife.time < this.startAt) return null;
    if (schleife.progress(this.slot, this.side) >= 1) {
      // Merkt erst nach der Reaktionszeit, dass dieser Schnürsenkel fertig ist.
      if (this.noticeAt === null) {
        const lapse = this.rng.next() < this.profile.lapse ? 0.3 : 0;
        this.noticeAt =
          schleife.time + (reactionSample(this.rng, this.profile.reactionMs) / 1000) * 0.8 + lapse;
      } else if (schleife.time >= this.noticeAt) {
        this.noticeAt = null;
        this.side = this.side === 'left' ? 'right' : 'left';
      }
    }
    return this.thumb.crank(this.side === 'right' ? this.speed : -this.speed);
  }
}

export const SCHLEIFE: MicroDefinition<SchleifeGame> = {
  info: SCHLEIFE_INFO,
  create: (slots, rng) => new SchleifeGame(slots, rng),
  bot: (slot, profile, rng) => new SchleifeBot(slot, profile, rng),
};
