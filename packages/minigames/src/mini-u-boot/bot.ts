/**
 * Bot für Mini-U-Boot: holt die Perle mit dem besten Verhältnis aus Wert und Weg, behält die Luft
 * im Blick und schießt, wenn jemand auf gleicher Höhe vor ihm schwimmt. Neulinge tauchen zu spät auf.
 */
import {
  KitBot,
  gaussian,
  kitBotAdapter,
  kitIntruder,
  noisyStick,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { SUB_RULES, SubLogic, type Pearl, type Sub } from './logic.ts';

const R = SUB_RULES;

export class SubBot extends KitBot<SubLogic> {
  private surfacing = false;
  private reserve = 0.2;

  act(game: SubLogic): BotAction | null {
    const me = game.sub(this.slot);
    if (!me || !this.looks() || game.helpless(me)) return null;
    const { profile, rng } = this;
    // Luft für den Weg nach oben plus Vorsicht; das Gefühl dafür streut.
    const need = (R.breatheY - me.y) / R.move.maxSpeed / R.airS + this.reserve;
    if (!this.surfacing && me.air < need) {
      this.surfacing = true;
      this.decisions++;
    }
    if (this.surfacing && me.air > 0.95) {
      this.surfacing = false;
      this.reserve = 0.1 + gaussian(rng) * 0.12 * (1.1 - profile.awareness) * 2;
    }
    if (this.surfacing) return { stick: { x: me.stick.x * 0.4, y: 1 } };
    const goal = this.choose(game, me);
    const stick = goal
      ? noisyStick(Math.atan2(goal.y - me.y, goal.x - me.x), profile, rng)
      : { x: 0, y: -0.5 };
    const shoots = this.target(game, me) && rng.next() < 0.25 + profile.judgement * 0.6;
    return shoots ? { stick, press: ['a'] } : { stick };
  }

  private choose(game: SubLogic, me: Sub): Pearl | null {
    const clever = this.rng.next() < this.profile.judgement;
    let [best, bestCost]: [Pearl | null, number] = [null, Infinity];
    for (const pearl of game.pearls) {
      const way = Math.hypot(pearl.x - me.x, pearl.y - me.y);
      const cost = clever ? (way + 1) / pearl.worth : way;
      if (cost < bestCost) [best, bestCost] = [pearl, cost];
    }
    return best;
  }

  private target(game: SubLogic, me: Sub): boolean {
    if (game.clock.time < me.readyAt) return false;
    return game.subs.some((sub) => {
      const ahead = (sub.x - me.x) * me.way;
      const rich = game.board.get(sub.slot) > 1;
      const level = Math.abs(sub.y + sub.vy * 0.25 - me.y) < 0.7;
      return sub !== me && rich && ahead > 0.8 && ahead < 6 && level && !game.helpless(sub);
    });
  }
}

export const SUB_BOT_ADAPTER = kitBotAdapter(SubLogic, SubBot, {
  apply: (game, slot, { press, stick }) => {
    if (stick) game.steer(slot, stick.x, stick.y);
    if (press?.includes('a')) game.press(slot);
  },
});

export const SUB_INTRUDERS = [
  kitIntruder<SubLogic>('friedlich', 'Schießt nie', (game, _slot, normal) => {
    const action = normal.act(game);
    return action?.stick ? { stick: action.stick } : null;
  }),
];
