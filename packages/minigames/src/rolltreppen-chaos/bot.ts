/**
 * Bot für Rolltreppen-Chaos: nimmt die nächste Treppe, die hochfährt, und achtet je nach Können
 * darauf, ob sie blinkt. Schwache Bots merken spät, dass ihre Treppe umgedreht hat.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { ROLL_RULES, RollLogic, type Shopper, type Stair } from './logic.ts';

export class RollBot extends KitBot<RollLogic> {
  private goal: Stair | null = null;
  private slip = 0;

  act(game: RollLogic): BotAction | null {
    const me = game.shopper(this.slot);
    if (!me || game.sliding(me) || !this.looks()) return null;
    if (me.stair) {
      this.goal = null;
      // Fast unten auf einer Treppe abwärts: gleich ganz hinunter und eine andere nehmen.
      return { stick: { x: 0, y: me.stair.up || me.along > 0.75 ? 1 : -1 } };
    }
    const known = this.goal?.level === me.floor ? this.goal : null;
    if (!known || !known.up || this.rng.next() < 0.1) {
      const next = this.choose(game, me);
      if (next !== this.goal) this.slip = gaussian(this.rng) * (0.1 + this.profile.aimNoise);
      this.goal = next;
      this.decisions++;
    }
    const { goal } = this;
    if (!goal) return { stick: { x: 0, y: 0 } };
    const way = goal.foot + this.slip - me.x;
    this.slip *= 0.7;
    const x = Math.max(-1, Math.min(1, way * 1.5));
    return { stick: { x, y: Math.abs(way) < 0.7 && goal.up ? 0.9 : 0.1 } };
  }

  private choose(game: RollLogic, me: Shopper): Stair | null {
    const { profile, rng } = this;
    const level = game.stairs.filter((stair) => stair.level === me.floor);
    if (level.length === 0) return null;
    if (rng.next() > profile.judgement + 0.25) return rng.pick(level);
    const reads = rng.next() < profile.awareness;
    const cost = (stair: Stair) => {
      const away = Math.abs(stair.foot - me.x) / ROLL_RULES.walk;
      const goesUp = reads && stair.warned ? !stair.up : stair.up;
      return away + (goesUp ? 0 : 3);
    };
    return level.reduce((best, stair) => (cost(stair) < cost(best) ? stair : best));
  }
}

/** Rolltreppen-Chaos für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const ROLL_BOT_ADAPTER = kitBotAdapter(RollLogic, RollBot, {
  apply: (game, slot, { stick }) => {
    if (stick) game.steer(slot, stick.x, stick.y);
  },
});

export const ROLL_INTRUDERS = [
  kitIntruder<RollLogic>('immer-hoch', 'Nimmt stur die nächste Treppe', (game, slot) => {
    const me = game.shopper(slot);
    if (!me || me.stair) return { stick: { x: 0, y: 1 } };
    const level = game.stairs.filter((stair) => stair.level === me.floor);
    const [near] = level.sort((a, b) => Math.abs(a.foot - me.x) - Math.abs(b.foot - me.x));
    if (!near) return null;
    return { stick: { x: Math.max(-1, Math.min(1, (near.foot - me.x) * 3)), y: 0.6 } };
  }),
];
