/**
 * Bot für Schnecken-Post: schätzt für jeden Brief den Weg samt Kasten ab. Könner jagen Schnecken
 * nur nahe am passenden Kasten und liefern sie sofort; Neulinge sammeln wahllos und trödeln.
 */
import {
  KitBot,
  distance,
  kitBotAdapter,
  kitIntruder,
  noisyStick,
  stickOnto,
  type BotAction,
  type Point,
} from '@chaos-party/minigame-kit';
import { BOXES, POST_RULES as R, PostLogic, type Carrier, type Mail } from './logic.ts';

const boxOf = (stamp: number): Point => BOXES[stamp] ?? { x: 0, z: 0 };

export class PostBot extends KitBot<PostLogic> {
  private wish = -1;

  act(game: PostLogic): BotAction | null {
    const me = game.carrier(this.slot);
    if (!me || !this.looks()) return null;
    const goal = this.choose(game, me);
    if (!goal) return { stick: { x: 0, y: 0 } };
    return { stick: stickOnto(me, goal, this.profile, this.rng, R.walk.speed) };
  }

  private choose(game: PostLogic, me: Carrier): Point | null {
    const { profile, rng } = this;
    const snail = me.stack.find(({ mail }) => mail.snail);
    // Die Schnecke zuerst, sonst rutscht sie weg.
    if (snail && rng.next() < profile.judgement + 0.15) return boxOf(snail.mail.stamp);
    const boxes = me.stack.map(({ mail }) => boxOf(mail.stamp));
    const nearest = boxes.sort((a, b) => distance(me, a) - distance(me, b))[0];
    if (nearest && (me.stack.length >= R.stack || !game.clock.fitsBeforeEnd(4))) return nearest;
    const kept = game.mail.find(({ id }) => id === this.wish);
    if (kept && rng.next() < 0.75) return kept;
    const cost = (mail: Mail) => {
      const way = distance(me, mail) * (mail.snail ? 1.7 : 1);
      const home = distance(mail, boxOf(mail.stamp));
      const same = me.stack.some((item) => item.mail.stamp === mail.stamp) ? 2.5 : 0;
      const late = mail.snail && home / R.walk.speed > R.slipS * 0.7 ? 6 : 0;
      const rivals = game.carriers.some((o) => o !== me && distance(o, mail) < distance(me, mail));
      const plan = home * 0.6 - same + late + (rivals ? 2 : 0) - (mail.snail ? 3 : 0);
      return way + plan * profile.judgement + rng.next() * (1 - profile.judgement) * 6;
    };
    const best = game.mail
      .map((mail) => ({ mail, price: cost(mail) }))
      .sort((a, b) => a.price - b.price)[0];
    if (nearest && (!best || distance(me, nearest) < best.price)) return nearest;
    if (best && best.mail.id !== this.wish) {
      this.wish = best.mail.id;
      this.decisions++;
    }
    return best?.mail ?? nearest ?? null;
  }
}

export const SCHNECKENPOST_BOT_ADAPTER = kitBotAdapter(PostLogic, PostBot, {
  apply: (game, slot, { stick }) => {
    if (stick) game.steer(slot, stick.x, stick.y);
  },
});

export const SCHNECKENPOST_INTRUDERS = [
  kitIntruder<PostLogic>('jaeger', 'Jagt nur Schnecken', (game, slot, normal) => {
    const me = game.carrier(slot);
    if (!me) return null;
    const load = me.stack[0]?.mail;
    const snails = game.mail.filter(({ snail }) => snail);
    const next = snails.sort((a, b) => distance(me, a) - distance(me, b))[0];
    const goal = load ? boxOf(load.stamp) : next;
    if (!goal) return normal.act(game);
    const angle = Math.atan2(goal.z - me.z, goal.x - me.x);
    return { stick: noisyStick(angle, normal.profile, { next: () => 0.5 } as never) };
  }),
];
