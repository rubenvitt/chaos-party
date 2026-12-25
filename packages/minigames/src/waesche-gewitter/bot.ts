/**
 * Bot von Wäsche vorm Gewitter: läuft zur trockenen Wäsche, die sich lohnt, pflückt einen Stapel und
 * trägt ihn heim. Bei einer Bö bleibt er stehen, wenn er sie rechtzeitig bemerkt.
 */
import { KitBot, kitBotAdapter, kitIntruder, type BotAction } from '@chaos-party/minigame-kit';
import { LAUNDRY_RULES as R, LaundryLogic, type Cloth, type Helper } from './logic.ts';

export class LaundryBot extends KitBot<LaundryLogic> {
  private goal: number | null = null;
  private want = 3;
  private gust = 0;

  act(game: LaundryLogic): BotAction | null {
    const now = game.clock.time;
    if (game.warning !== null) this.senses.see(Math.round(game.gustAt * 10), now);
    if (!this.looks()) return null;
    const { profile, rng } = this;
    const me = game.helper(this.slot);
    if (!me) return null;
    const key = Math.round(game.gustAt * 10);
    const blows = game.warning !== null && this.senses.noticed(key, now, true);
    if (blows && me.pile.length >= R.gustMin && this.gust !== key && game.gustAt - now < 0.5) {
      return { stick: { x: 0, y: 0 } };
    }
    const late = game.clock.remainingS < Math.abs(me.x - R.basket) / game.speed(me) + 1;
    if (me.pile.length >= this.want || (late && me.pile.length > 0)) return this.home(me);
    const open = game.cloths.filter(({ at }) => at === 'leine' || at === 'boden');
    // Weniger Geübte verschätzen sich mit der Armlänge und greifen ins Leere.
    const arm = R.reach * (0.9 + rng.next() * 1.8 * (1 - profile.judgement) ** 2);
    const near = open.some(({ x }) => Math.abs(x - me.x) <= arm);
    if (me.pile.length === 0 && (this.goal === null || near))
      this.want = this.choose(game, me, open);
    const goal = open.find(({ id }) => id === this.goal);
    if (near && (!goal || Math.abs(goal.x - me.x) < 1.6)) {
      this.decisions++;
      return rng.next() < profile.lapse ? null : { stick: { x: 0, y: 0 }, press: ['a'] };
    }
    if (!goal) {
      this.want = Math.max(this.choose(game, me, open), 1);
      if (this.goal === null) return this.home(me);
      return null;
    }
    return { stick: { x: goal.x > me.x ? 1 : -1, y: 0 } };
  }

  private home(me: Helper): BotAction {
    this.goal = null;
    return { stick: { x: me.x > R.basket ? -1 : 0, y: 0 } };
  }

  /** Sucht ein Ziel und merkt es sich; liefert, wie viele Teile auf den Arm sollen. */
  private choose(game: LaundryLogic, me: Helper, open: readonly Cloth[]): number {
    const { profile, rng } = this;
    let top = -Infinity;
    this.goal = null;
    for (const cloth of open) {
      const around = open.filter((o) => Math.abs(o.x - cloth.x) < 1.2);
      const gain = around.reduce((sum, o) => sum + (o.wet ? R.wet : R.worth[o.kind]), 0);
      const way = (Math.abs(cloth.x - me.x) + (cloth.x - R.basket)) / R.walk + 1.4;
      const crowd = game.helpers.filter(
        (who) => who !== me && Math.abs(who.x - cloth.x) < 1.2,
      ).length;
      // Was bald nass wird, geht vor, wenn jemand vorausschaut.
      const urgent = !cloth.wet && cloth.x > game.rainX - 4 ? profile.judgement * 1.2 : 0;
      const value = Math.min(gain, 9) / way + urgent - crowd * 0.4;
      const guess = value + rng.next() * 7 * (1 - profile.judgement) ** 2;
      if (guess > top) [top, this.goal] = [guess, cloth.id];
    }
    return Math.min(R.most, 2 + Math.floor(rng.next() * (1.6 + profile.judgement * 1.8)));
  }
}

export const LAUNDRY_BOT_ADAPTER = kitBotAdapter(LaundryLogic, LaundryBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x);
    if (action.press?.includes('a')) game.press(slot);
  },
});

/** Holt nur, was direkt neben dem Korb hängt. */
export const LAUNDRY_INTRUDERS = [
  kitIntruder<LaundryLogic>('bequem', 'Nur neben dem Korb', (game, slot) => {
    const me = game.helper(slot);
    if (!me) return null;
    const open = game.cloths.filter(({ at }) => at === 'leine' || at === 'boden');
    const first = open.sort((a, b) => a.x - b.x)[0];
    if (me.pile.length >= 3 || !first) return { stick: { x: -1, y: 0 } };
    const gap = first.x - me.x;
    if (Math.abs(gap) < R.reach * 0.8) return { stick: { x: 0, y: 0 }, press: ['a'] };
    return { stick: { x: Math.sign(gap), y: 0 } };
  }),
];
