/**
 * Bot für Klopapier-Abhang: sucht sich eine freie Spur und ist gern dünn, aber nie leer. Wird das
 * Papier knapp, steuert er auf fremde Bahnen.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { KLO_RULES, KloLogic, type Roll } from './logic.ts';

const R = KLO_RULES;
const LANES = Array.from({ length: 11 }, (_, n) => ((n - 5) / 5) * (R.halfX - 0.5));

export class KloBot extends KitBot<KloLogic> {
  private lane = 0;

  act(game: KloLogic): BotAction | null {
    const me = game.roll(this.slot);
    if (!me || !this.looks()) return null;
    const { profile, rng } = this;
    const cost = (x: number) =>
      this.dangers(game, me, x) + this.thirst(game, me, x) + Math.abs(x - me.x) * 0.25;
    const best = LANES.reduce((a, b) => (cost(b) < cost(a) ? b : a));
    if (best !== this.lane) this.decisions++;
    // Schwache Bots bleiben öfter bei ihrer alten Spur.
    if (rng.next() < 0.25 + profile.judgement * 0.75) this.lane = best;
    const way = this.lane - me.x + gaussian(rng) * profile.aimNoise * 2.5;
    return { stick: { x: Math.max(-1, Math.min(1, way * 1.6)), y: 0.5 } };
  }

  private dangers(game: KloLogic, me: Roll, x: number): number {
    const seesM = 6 + this.profile.awareness * 9;
    const robust = me.paper > R.sturdy + 0.05;
    let sum = 0;
    for (const { at, x: spot, stump, flat } of game.bumps) {
      const ahead = at - me.distance;
      if (flat || ahead < 0 || ahead > seesM || (robust && !stump)) continue;
      // Auch quer im Weg liegt es schlecht, wenn es nah ist.
      const reach = game.radiusOf(me) + (stump ? 0.65 : 0.4);
      if (Math.abs(spot - x) < reach) sum += (stump ? 12 : 7) * (1.2 - ahead / seesM);
    }
    return sum;
  }

  private thirst(game: KloLogic, me: Roll, x: number): number {
    let foreign = 0;
    for (let ahead = 2; ahead <= 10; ahead += 2) {
      const owner = game.paper.get(game.cellAt(x, me.distance + ahead));
      if (owner !== undefined && owner !== this.slot) foreign++;
    }
    return me.paper < 0.3 ? -foreign * 1.6 : foreign * 0.5 * me.paper;
  }
}

/** Klopapier-Abhang für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const KLO_BOT_ADAPTER = kitBotAdapter(KloLogic, KloBot, {
  apply: (game, slot, { stick }) => {
    if (stick) game.steer(slot, stick.x, stick.y);
  },
});

export const KLO_INTRUDERS = [
  kitIntruder<KloLogic>('schussfahrt', 'Lenkt nie', () => ({ stick: { x: 0, y: 1 } })),
  kitIntruder<KloLogic>('papierjaeger', 'Fährt immer dem Vordermann nach', (game, slot) => {
    const me = game.roll(slot);
    const ahead = game.rolls.filter((roll) => me && roll.distance > me.distance + 0.5);
    const [first] = ahead.sort((a, b) => a.distance - b.distance);
    return { stick: { x: me && first ? Math.sign(first.x - me.x) : 0, y: 1 } };
  }),
];
