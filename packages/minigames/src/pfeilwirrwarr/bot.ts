/**
 * Bot für Pfeilwirrwarr: braucht seine Reaktionszeit, bei Rot und mit Ablenkern länger. Unter Druck
 * springt er manchmal dorthin, wohin der rote Pfeil zeigt oder die kleinen Pfeile weisen.
 */
import {
  KitBot,
  kitBotAdapter,
  kitIntruder,
  reactionSample,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { PfeilLogic, WAYS } from './logic.ts';

export class PfeilBot extends KitBot<PfeilLogic> {
  private wave = -1;
  private side: number | null = null;
  private actAt = 0;
  private fixAt = Infinity;

  act(game: PfeilLogic): BotAction | null {
    if (game.phase !== 'pfeil') return null;
    const { profile, rng } = this;
    const now = game.clock.time;
    if (this.wave !== game.wave) {
      this.wave = game.wave;
      const hard = (game.red ? 1.35 : 1) + (game.decoys.length > 0 ? 0.25 : 0);
      this.actAt = now + 0.1 + (reactionSample(rng, profile.reactionMs) / 1000) * hard;
      this.side = this.choose(game);
      // Merkt er den Irrtum, springt er noch um, wenn die Zeit reicht.
      const notices = this.side !== game.safe && rng.next() < profile.awareness * 0.7;
      this.fixAt = notices ? this.actAt + 0.35 + profile.reactionMs / 900 : Infinity;
      if (rng.next() < profile.lapse) this.actAt = Infinity;
    }
    if (now >= this.fixAt) {
      this.side = game.safe;
      this.fixAt = Infinity;
      this.actAt = now;
    }
    if (now < this.actAt || this.side === null) return null;
    this.actAt = Infinity;
    this.decisions++;
    const way = WAYS[this.side] ?? WAYS[0];
    return { stick: { x: way.x, y: way.z } };
  }

  private choose(game: PfeilLogic): number {
    const { profile, rng } = this;
    const slip = 1 - profile.judgement;
    if (game.red && rng.next() < 0.06 + slip * 0.5) return game.arrow;
    if (game.decoys.length > 0 && rng.next() < 0.03 + slip * 0.28) return game.decoys[0] ?? 0;
    if (rng.next() < slip * 0.06) return Math.floor(rng.next() * WAYS.length);
    return game.safe;
  }
}

/** Pfeilwirrwarr für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const PFEIL_BOT_ADAPTER = kitBotAdapter(PfeilLogic, PfeilBot, {
  apply: (game, slot, { stick }) => {
    if (stick) game.point(slot, stick.x, stick.y);
  },
});

export const PFEIL_INTRUDERS = [
  kitIntruder<PfeilLogic>('blind', 'Folgt jedem Pfeil, auch dem roten', (game) => {
    const way = WAYS[game.arrow] ?? WAYS[0];
    return { stick: { x: way.x, y: way.z } };
  }),
  kitIntruder<PfeilLogic>('nachbar', 'Springt immer dem Führenden hinterher', (game, slot) => {
    const others = game.sailors.filter((sailor) => sailor.slot !== slot);
    others.sort((a, b) => game.board.get(b.slot) - game.board.get(a.slot));
    const side = others[0]?.side ?? null;
    const way = side === null ? null : WAYS[side];
    return way ? { stick: { x: way.x, y: way.z } } : null;
  }),
];
