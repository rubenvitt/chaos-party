/**
 * Bot der Wurm-Fütterung: sammelt die gewünschte Sorte und wirft, sobald genug in der Tasche ist
 * oder der Wurm knurrt. Falsche Früchte lässt er unterwegs fallen; Schwächere vergessen das.
 */
import {
  bestOf,
  distance,
  isStunned,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  stickOnto,
  stickTo,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { WORM_RULES as R, WormLogic, type Feeder } from './logic.ts';

export class WormBot extends KitBot<WormLogic> {
  private want = 2;
  private target = -1;

  act(game: WormLogic): BotAction | null {
    const now = game.clock.time;
    const order = Math.round(game.wishAt * 10);
    this.senses.see(order, now);
    if (!this.looks()) return null;
    const { profile, rng } = this;
    const me = game.feeder(this.slot);
    if (!me || isStunned(me, now) || !this.senses.noticed(order, now)) return null;
    const right = me.pocket.filter((kind) => kind === game.wish).length;
    const wrong = me.pocket.length - right;
    const reach = distance(me, game.mouth) < R.throwR * 0.93;
    if (wrong > 0 && !reach && right <= wrong && rng.next() < profile.judgement)
      return { press: ['a'] };
    const hungry = game.belly < 30 || game.wishAt - now < 2.2 || game.clock.remainingS < 3;
    if (right > 0 && (right >= this.want || hungry || me.pocket.length >= R.most)) {
      if (!reach) return { stick: stickTo(me, game.mouth, profile, rng) };
      if (wrong === 0 || rng.next() > profile.judgement) {
        this.decisions++;
        this.want = Math.min(R.most, 1 + Math.floor(rng.next() * (1 + profile.judgement * 2.4)));
        return { stick: { x: 0, y: 0 }, press: ['a'] };
      }
    }
    const fruit = this.seek(game, me);
    if (!fruit) return { stick: stickTo(me, game.mouth, profile, rng, 2) };
    return { stick: stickOnto(me, fruit, profile, rng, R.walk) };
  }

  private seek(game: WormLogic, me: Feeder) {
    const { profile, rng } = this;
    const ripe = game.fruits.filter(({ kind }) => kind === game.wish);
    const held = ripe.find(({ id }) => id === this.target);
    if (held) return held;
    const next = bestOf(ripe, (fruit) => {
      const rivals = game.feeders.filter(
        (who) => who !== me && distance(who, fruit) < distance(me, fruit),
      );
      return -distance(me, fruit) - rivals.length * 1.2 + rng.next() * 5 * (1 - profile.judgement);
    });
    this.target = next?.id ?? -1;
    return next;
  }
}

export const WORM_BOT_ADAPTER = kitBotAdapter(WormLogic, WormBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('a')) game.press(slot);
  },
});

/** Wirft nur volle Taschen, egal wie laut der Wurm knurrt. */
export const WORM_INTRUDERS = [
  kitIntruder<WormLogic>('hamster', 'Hamstert immer drei', (game, slot, normal) => {
    const action = normal.act(game);
    const right = game.feeder(slot)?.pocket.filter((kind) => kind === game.wish).length ?? 0;
    return right > 0 && right < R.most ? (action?.stick ? { stick: action.stick } : null) : action;
  }),
];
