/**
 * Bot für Tortenschleuder: hebt den Deckel zu einem geplanten Moment vor dem Einschlag (Taktfehler
 * des Profils) und lässt ihn danach wieder sinken. Gutes Urteil zielt auf jemanden mit kaputtem
 * oder unten gehaltenem Deckel, schlechtes irgendwohin. Wer unsicher ist, hebt früh.
 */
import {
  KitBot,
  gaussian,
  isStunned,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { TortenLogic, type Guest } from './logic.ts';

export class TortenBot extends KitBot<TortenLogic> {
  /** Geplanter Hebe-Moment je Torte. */
  private readonly plans = new Map<number, number>();

  act(game: TortenLogic): BotAction | null {
    const me = game.guest(this.slot);
    const now = game.clock.time;
    if (!me || isStunned(me, now)) return null;
    const mine = game.cakes.filter((cake) => {
      this.senses.see(cake.id, cake.thrownAt);
      return cake.to === me && this.senses.noticed(cake.id, now);
    });
    const due = mine.some((cake) => now >= this.plan(cake.id, cake.landsAt));
    const aim: BotAction = this.looks() ? this.aim(game, me) : {};
    if (due && !me.holding) {
      this.decisions++;
      return { ...aim, hold: ['a'] };
    }
    if (!due && me.holding) return { ...aim, release: ['a'] };
    return aim.stick ? aim : null;
  }

  private plan(id: number, landsAt: number): number {
    const known = this.plans.get(id);
    if (known !== undefined) return known;
    const { timingSdMs, judgement, lapse } = this.profile;
    // Mutige warten bis zum letzten Moment, Unsichere heben früh und sicher.
    const late = this.rng.next() < judgement;
    let at = landsAt - (late ? 0.16 : 0.45) + (gaussian(this.rng) * timingSdMs) / 1000;
    if (this.rng.next() < lapse) at = landsAt + 1;
    this.plans.set(id, at);
    return at;
  }

  private aim(game: TortenLogic, me: Guest): BotAction {
    const good = this.rng.next() < this.profile.judgement;
    const others = game.guests.filter((who) => who !== me);
    const open = (who: Guest) => (who.lid <= 0 ? 4 : 0) - who.lid + game.board.get(who.slot) * 0.05;
    const goal = good
      ? others.sort((a, b) => open(b) - open(a))[0]
      : others[Math.floor(this.rng.next() * others.length)];
    const angle = goal ? Math.atan2(goal.z - me.z, goal.x - me.x) : 0;
    const noisy = angle + gaussian(this.rng) * this.profile.aimNoise;
    return { stick: { x: Math.cos(noisy), y: Math.sin(noisy) } };
  }
}

/** Tortenschleuder für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const TORTEN_BOT_ADAPTER = kitBotAdapter(TortenLogic, TortenBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.hold?.includes('a')) game.lift(slot);
    if (action.release?.includes('a')) game.lower(slot);
    if (action.press?.includes('a')) {
      game.lift(slot);
      game.lower(slot);
    }
  },
});

/** Störer: hält den Deckel immer oben. */
export const TORTEN_INTRUDERS = [
  kitIntruder<TortenLogic>('igler', 'Einigler (Deckel immer oben)', () => ({
    hold: ['a'],
  })),
];
