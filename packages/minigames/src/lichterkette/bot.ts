/**
 * Bot für Lichterkette: entscheidet für jede Lampe, zu der sein Punkt springt, einmal, ob er
 * drückt, und trifft den Moment mit seinem Zeitfehler. Dreht um, wenn hinter ihm deutlich mehr zu
 * holen ist. Schwache Bots halten brennende Lampen öfter für offen und lassen offene aus.
 */
import {
  KitBot,
  gaussian,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { KETTE_RULES, KetteLogic, ringBulb, type Runner } from './logic.ts';

export class KetteBot extends KitBot<KetteLogic> {
  private aimed = -1;
  private pressAt: number | null = null;

  act(game: KetteLogic): BotAction | null {
    const me = game.runner(this.slot);
    const now = game.clock.time;
    if (!me || now < me.shortUntil) return null;
    if (this.pressAt !== null && now >= this.pressAt) {
      this.pressAt = null;
      this.decisions++;
      return { press: ['a'] };
    }
    const next = ringBulb(me.bulb + me.dir);
    if (this.aimed === next || this.pressAt !== null) return null;
    this.aimed = next;
    if (this.wantsTurn(game, me)) {
      this.decisions++;
      this.aimed = -1;
      return { press: ['b'] };
    }
    const wrong = this.rng.next() < this.profile.falseStart * 0.35;
    if (game.open(next) !== wrong && this.rng.next() > this.profile.lapse * 2) {
      const slip = (gaussian(this.rng) * this.profile.timingSdMs) / 1000;
      this.pressAt = me.nextAt + game.hopS * 0.5 + slip;
    }
    return null;
  }

  /** Lohnt sich die andere Richtung deutlich mehr? */
  private wantsTurn(game: KetteLogic, me: Runner): boolean {
    if (this.rng.next() > this.profile.judgement * 0.5) return false;
    return this.harvest(game, me, -1) > this.harvest(game, me, 1) * 1.3 + 2;
  }

  private harvest(game: KetteLogic, me: Runner, side: 1 | -1): number {
    let sum = 0;
    for (let ahead = 1; ahead <= 7; ahead++) {
      const bulb = ringBulb(me.bulb + me.dir * side * ahead);
      if (!game.open(bulb)) continue;
      const run = Math.min(KETTE_RULES.maxPoints, game.run(this.slot, bulb));
      sum += run * 0.9 ** ahead;
    }
    return sum;
  }
}

export const KETTE_BOT_ADAPTER = kitBotAdapter(KetteLogic, KetteBot, {
  apply: (game, slot, action) => {
    if (action.press?.includes('b')) game.turn(slot);
    if (action.press?.includes('a')) game.light(slot);
  },
});

export const KETTE_INTRUDERS = [
  // Tippt A im Takt der Sprünge, ohne hinzusehen.
  kitIntruder<KetteLogic>('takt', 'Blind im Takt', (game, slot) => {
    const me = game.runner(slot);
    if (!me) return null;
    const middle = me.nextAt - game.hopS / 2;
    return Math.abs(game.clock.time - middle) < 1 / 120 ? { press: ['a'] } : null;
  }),
];
