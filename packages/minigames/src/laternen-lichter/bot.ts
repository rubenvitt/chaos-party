/**
 * Bot für Laternen-Lichter: läuft zur Laterne, die für den Weg am meisten bringt: dunkle anzünden,
 * eigene flackernde nachstellen, fremde auspusten und gleich selbst anzünden. Schwache Bots
 * übersehen das Flackern und laufen öfter zu irgendeiner.
 */
import {
  KitBot,
  distance,
  kitBotAdapter,
  kitIntruder,
  stickOnto,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { LATERNEN_RULES, LaternenLogic, type Lighter } from './logic.ts';

export class LaternenBot extends KitBot<LaternenLogic> {
  private goal = -1;
  private keepUntil = 0;

  act(game: LaternenLogic): BotAction | null {
    const me = game.lighter(this.slot);
    const now = game.clock.time;
    if (!me || now < me.busyUntil || !this.looks()) return null;
    if (this.goal < 0 || now >= this.keepUntil) {
      this.goal = this.choose(game, me);
      this.keepUntil = now + 1;
      this.decisions++;
    }
    const spot = game.spots[this.goal];
    if (!spot) return null;
    const stick = stickOnto(me, spot, this.profile, this.rng, LATERNEN_RULES.speed);
    const rash = this.rng.next() < this.profile.falseStart * 0.3;
    if (game.reachable(me) !== this.goal && !rash) return { stick };
    if (this.rng.next() < this.profile.lapse * 2) return { stick };
    this.decisions++;
    this.goal = -1;
    return { stick, press: ['a'] };
  }

  private choose(game: LaternenLogic, me: Lighter): number {
    const sharp = this.rng.next() < this.profile.judgement;
    const { speed, mothS, flickerS, handS, blowS } = LATERNEN_RULES;
    const left = game.clock.remainingS;
    let best = 0;
    let bestValue = -Infinity;
    for (const [lantern, spot] of game.spots.entries()) {
      const owner = game.lights.at(lantern);
      const way = Math.max(0, distance(me, spot) - 1) / speed + handS;
      const age = game.age(lantern);
      const burn = Math.min(mothS, left - way);
      let value = burn;
      if (owner === this.slot) {
        value = age > flickerS - 1.5 && age + way < mothS ? Math.min(age, left) * 1.1 : 0;
      } else if (owner !== 0) value = burn + (mothS - age) / 3;
      const time = way + (owner !== 0 && owner !== this.slot ? blowS : 0);
      // Wo schon jemand steht, ist das Licht gleich wieder weg.
      const rival = game.lighters.some(
        (other) => other !== me && distance(other, spot) < Math.min(2.5, distance(me, spot)),
      );
      if (rival && sharp) value *= 0.5;
      if (!sharp) value = owner === this.slot ? 0 : 4 + this.rng.next() * 6;
      value /= time + 0.4;
      if (value > bestValue) [best, bestValue] = [lantern, value];
    }
    return best;
  }
}

export const LATERNEN_BOT_ADAPTER = kitBotAdapter(LaternenLogic, LaternenBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('a')) game.handle(slot);
  },
});

export const LATERNEN_INTRUDERS = [
  // Bleibt bei der Laterne in der Mitte und drückt.
  kitIntruder<LaternenLogic>('waechter', 'Bewacht eine Laterne', (game, slot) => {
    const me = game.lighter(slot);
    const stick = me ? { x: -Math.sign(me.x), y: -Math.sign(me.z) } : { x: 0, y: 0 };
    return { stick, press: ['a'] };
  }),
];
