/**
 * Bot für Goldfisch-Teich: duckt sich und schnappt zu, wenn genug Fische im Netz wären. Gutes
 * Urteil wartet auf zwei bis drei, nimmt aber mit, was da ist, wenn ein Fisch schon lange
 * verweilt oder die Zeit knapp wird. Schlechtes Urteil springt beim ersten Fisch auf, und eine
 * Fehlreaktion (`falseStart`) schnappt ins Leere.
 */
import { KitBot, kitBotAdapter, kitIntruder, type BotAction } from '@chaos-party/minigame-kit';
import { TeichLogic, weight, type Angler } from './logic.ts';

export class TeichBot extends KitBot<TeichLogic> {
  /** Ab so viel Gewicht im Netz schnappt er zu. */
  want = 1;
  private snapAt: number | null = null;
  private duckAt = 0;

  act(game: TeichLogic): BotAction | null {
    const me = game.angler(this.slot);
    const now = game.clock.time;
    if (!me) return null;
    if (!me.held) return this.crouch(me, now);
    if (this.snapAt !== null) {
      if (now < this.snapAt) return null;
      this.snapAt = null;
      this.duckAt = 0;
      return { release: ['a'] };
    }
    if (me.duckedAt === null || !this.looks()) return null;
    const { profile, rng } = this;
    const worth = weight(game.inReach(me));
    // Wer lange wartet, verliert die Geduld; das Ende der Zeit drängt alle.
    const waited = now - me.duckedAt;
    const patience = waited > 5 ? 1 : this.want;
    const late = game.clock.remainingS < 1 + profile.reactionMs / 1000;
    const jumpy = rng.next() < profile.falseStart * 0.12;
    if (jumpy || (worth > 0 && (worth >= patience || late))) {
      this.decisions++;
      this.snapAt = now + (profile.reactionMs / 1000) * (0.5 + rng.next() * 0.6);
    }
    return null;
  }

  private crouch(me: Angler, now: number): BotAction | null {
    const { profile, rng } = this;
    if (this.duckAt === 0) {
      this.duckAt = Math.max(now, me.busyUntil) + (profile.reactionMs / 1000) * rng.next();
      const good = rng.next() < profile.judgement;
      this.want = good ? 3 + Math.floor(rng.next() * 2) : 1 + Math.floor(rng.next() * 2);
    }
    return now < this.duckAt ? null : { hold: ['a'] };
  }
}

/** Goldfisch-Teich für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const TEICH_BOT_ADAPTER = kitBotAdapter(TeichLogic, TeichBot, {
  apply: (game, slot, action) => {
    if (action.hold?.includes('a') || action.press?.includes('a')) game.duck(slot);
    if (action.release?.includes('a') || action.press?.includes('a')) game.release(slot);
  },
});

/** Störer mit fester Wunschmenge, aber der normalen Reaktionszeit. */
const stubborn = (id: string, label: string, want: number) =>
  kitIntruder<TeichLogic>(id, label, (game, _slot, normal) => {
    if (normal instanceof TeichBot) normal.want = want;
    return normal.act(game);
  });

export const TEICH_INTRUDERS = [
  stubborn('gierig', 'Gierig (ab 1)', 1),
  stubborn('geduldig', 'Geduldig (ab 4)', 4),
];
