/**
 * Bot von Arche zimmern: rechnet aus, welches Leck je Sekunde am meisten bringt, und gibt den
 * großen einen Zuschlag, je voller das Boot ist. Schwächere verschätzen sich und hämmern langsamer.
 */
import {
  bestOf,
  distance,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  stickTo,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { ARK_RULES as R, ArkLogic, type Leak, type Shipwright } from './logic.ts';

export class ArkBot extends KitBot<ArkLogic> {
  private target = -1;

  act(game: ArkLogic): BotAction | null {
    for (const leak of game.leaks) this.senses.see(leak.id, game.clock.time);
    this.settle(0.6);
    if (!this.looks()) return null;
    const { profile, rng } = this;
    const me = game.worker(this.slot);
    if (!me) return null;
    const known = game.leaks.filter(({ id }) => this.senses.noticed(id, game.clock.time));
    let goal = known.find(({ id }) => id === this.target);
    if (!goal) {
      goal = bestOf(known, (leak) => this.worth(game, me, leak));
      this.target = goal?.id ?? -1;
      if (goal) this.decisions++;
    }
    if (!goal) return { stick: { x: 0, y: 0 } };
    if (distance(me, goal) > R.reach * 0.75) return { stick: stickTo(me, goal, profile, rng, 0.4) };
    const slip = rng.next() < profile.lapse * 2;
    return slip ? { stick: { x: 0, y: 0 } } : { stick: { x: 0, y: 0 }, press: ['a'] };
  }

  private worth(game: ArkLogic, me: Shipwright, leak: Leak): number {
    const { profile, rng } = this;
    const time = distance(me, leak) / R.walk + leak.left * 0.25;
    const helpers = game.crew.filter((who) => who !== me && distance(who, leak) < 1.6).length;
    const gain = leak.left + (leak.big ? R.big.bonus + 2 + game.water / 12 : R.small.bonus);
    return (
      (gain / (time + 0.3) / (1 + helpers)) * (1 + (rng.next() - 0.5) * (1.6 - profile.judgement))
    );
  }
}

export const ARK_BOT_ADAPTER = kitBotAdapter(ArkLogic, ArkBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('a')) game.press(slot);
  },
});

/** Nimmt nur kleine Lecks und lässt die großen laufen. */
export const ARK_INTRUDERS = [
  kitIntruder<ArkLogic>('rosinen', 'Nur kleine Lecks', (game, slot) => {
    const me = game.worker(slot);
    const small = game.leaks.filter(({ big }) => !big);
    const goal = me && bestOf(small, (leak) => -distance(me, leak));
    if (!me || !goal) return { stick: { x: 0, y: 0 } };
    const near = distance(me, goal) < R.reach * 0.75;
    const stick = near ? { x: 0, y: 0 } : { x: goal.x - me.x, y: goal.z - me.z };
    const strikes = near && Math.round(game.clock.time * 60) % 13 === 0;
    return strikes ? { stick, press: ['a'] } : { stick };
  }),
];
