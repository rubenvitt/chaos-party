/**
 * Bot für Einkaufswagen: lädt, was auf dem Weg liegt, und fährt um die Regale herum zur näheren
 * Kasse. Auf freier Strecke springt er auf und rechtzeitig wieder ab; Neulinge springen auch vor
 * einem Regal auf oder rollen zu weit.
 */
import {
  KitBot,
  clearWay,
  distance,
  headingOf,
  kitBotAdapter,
  kitIntruder,
  noisyStick,
  vehicleSpeed,
  wayAround,
  wrapAngle,
  type BotAction,
  type Point,
} from '@chaos-party/minigame-kit';
import { CART_RULES, CartLogic, SHELVES, TILLS, type Cart } from './logic.ts';

const R = CART_RULES;
const MARGIN = R.radius - 0.05;

export class CartBot extends KitBot<CartLogic> {
  private goal: Point | null = null;
  private wish = -1;

  act(game: CartLogic): BotAction | null {
    const me = game.cart(this.slot);
    if (!me || !this.looks()) return null;
    const { profile, rng } = this;
    this.goal = this.choose(game, me);
    if (!this.goal) return null;
    const next = wayAround(me, this.goal, SHELVES, MARGIN);
    const gap = distance(me, next);
    const way = Math.atan2(next.z - me.z, next.x - me.x);
    const stick = noisyStick(way, profile, rng);
    const off = Math.abs(wrapAngle(headingOf(next.x - me.x, next.z - me.z) - me.heading));
    if (me.riding) {
      // Kurz vor dem Halt oder auf falschem Kurs wieder zu Fuß.
      const late = gap < 1 || off > 0.4;
      const jump = late && rng.next() > profile.lapse * 2;
      return jump ? { stick, press: ['a'] } : { stick };
    }
    const far = gap > 1.8;
    const free = clearWay(me, next, SHELVES, MARGIN) || rng.next() > profile.awareness;
    const ready = far && free && off < 0.12 + (1 - profile.judgement) * 0.2;
    if (ready && vehicleSpeed(me).along >= R.runUp && rng.next() < 0.4 + profile.judgement * 0.6) {
      this.decisions++;
      return { stick, press: ['a'] };
    }
    return { stick };
  }

  private choose(game: CartLogic, me: Cart): Point | null {
    const till = distance(me, TILLS[0]) < distance(me, TILLS[1]) ? TILLS[0] : TILLS[1];
    const worth = me.load.reduce((sum, value) => sum + value, 0);
    const enough = game.board.get(this.slot) + worth >= R.goal;
    const patience = this.profile.judgement > 0.5 ? 4 : 2;
    if (me.load.length >= patience || enough || !game.clock.fitsBeforeEnd(6)) {
      if (worth > 0) return till;
    }
    const { profile, rng } = this;
    const kept = game.ware.find(({ id }) => id === this.wish);
    if (kept && rng.next() < 0.6 + profile.judgement * 0.38) return kept;
    const price = ({ x, z, worth: value }: (typeof game.ware)[number]) =>
      (distance(me, { x, z }) + (clearWay(me, { x, z }, SHELVES, MARGIN) ? 0 : 2)) /
        (0.6 + value * 0.4) +
      // Könner lassen liegen, was ein anderer gleich hat.
      (game.carts.some((o) => o !== me && distance(o, { x, z }) < distance(me, { x, z }) - 0.5)
        ? profile.judgement * 1
        : 0) +
      // Und nehmen mit, was Richtung Kasse liegt.
      (me.load.length > 0 ? distance({ x, z }, till) * profile.judgement * 0.1 : 0) +
      rng.next() * (1 - profile.judgement) * 3;
    const priced = game.ware.map((item) => ({ item, cost: price(item) }));
    const best = priced.sort((a, b) => a.cost - b.cost)[0]?.item;
    if (best) this.wish = best.id;
    return best ?? (worth > 0 ? till : null);
  }
}

export const CART_BOT_ADAPTER = kitBotAdapter(CartLogic, CartBot, {
  apply: (game, slot, { press, stick }) => {
    if (stick) game.steer(slot, stick.x, stick.y);
    if (press?.includes('a')) game.press(slot);
  },
});

export const CART_INTRUDERS = [
  kitIntruder<CartLogic>('fussgaenger', 'Springt nie auf', (game, _slot, normal) => {
    const action = normal.act(game);
    return action?.stick ? { stick: action.stick } : null;
  }),
];
