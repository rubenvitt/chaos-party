/**
 * Bot für Pizza-Band: schaut, welche Pizza als Nächstes an seine Stelle kommt, und plant den Wurf
 * mit Vorhalt. Passt keine Hand, wirft er einen Belag in die Lücke, um neuen zu bekommen; Neulinge
 * werfen manchmal trotzdem auf die Pizza.
 */
import {
  LAG_RULES,
  TimedBot,
  kitBotAdapter,
  kitIntruder,
  pressTime,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { PIZZA_RULES as R, PizzaLogic, around } from './logic.ts';

const TURN = Math.PI * 2;
const BUTTONS = ['a', 'b'] as const;

export class PizzaBot extends TimedBot<PizzaLogic> {
  private seen = -1;

  act(game: PizzaLogic): BotAction | null {
    const now = game.clock.time;
    const ready = this.due(now);
    if (ready) return ready;
    if (!this.idle || !this.looks()) return null;
    const me = game.baker(this.slot);
    if (!me) return null;
    const { profile, rng } = this;
    // Die nächste Pizza, die man mit Flugzeit und Reaktion noch erwischt.
    const lead = R.flightS + profile.reactionMs / 1000;
    const coming = game.pizzas
      .map((pizza) => {
        const gap = around(me.angle - game.place(pizza.index));
        const wait = (gap < 0 ? gap + TURN : gap) / game.speed;
        return { pizza, wait: wait < lead - R.hit / game.speed ? wait + TURN / game.speed : wait };
      })
      .filter(({ pizza, wait }) => now + wait >= pizza.freshAt)
      .sort((a, b) => a.wait - b.wait)[0];
    if (!coming || coming.wait > 2.4) return null;
    const { pizza, wait } = coming;
    const turn = pizza.index + Math.floor((game.angle + wait * game.speed) / TURN) * 100;
    if (turn === this.seen) return null;
    this.seen = turn;
    // Wer weniger im Blick hat, merkt oft nicht, dass sein Belag gerade gefragt ist.
    const sees = () => rng.next() >= (1 - profile.awareness) * 0.5;
    const fits = ([0, 1] as const).filter(
      (hand) => pizza.desk.open.includes(me.hands[hand]) && sees(),
    );
    const at = now + Math.max(wait, lead) - R.flightS;
    if (rng.next() < profile.lapse) return null;
    for (const [n, hand] of fits.entries()) {
      const press = { press: [BUTTONS[hand]] };
      this.plan(pressTime(at + n * 0.12, profile, rng) - LAG_RULES.startS, press);
    }
    if (fits.length > 0) return null;
    const hand = rng.next() < 0.5 ? 0 : 1;
    const press = { press: [BUTTONS[hand]] };
    // In die Lücke hinter der Pizza; wer sich verguckt, trifft sie.
    const slip = rng.next() < (1 - profile.awareness) * 0.7;
    const half = TURN / R.pizzas / 2 / game.speed;
    this.plan(pressTime(slip ? at : at + half, profile, rng), press);
    return null;
  }
}

export const PIZZA_BOT_ADAPTER = kitBotAdapter(PizzaLogic, PizzaBot, {
  apply: (game, slot, { press }) => {
    if (press?.includes('a')) game.toss(slot, 0);
    if (press?.includes('b')) game.toss(slot, 1);
  },
});

export const PIZZA_INTRUDERS = [
  kitIntruder<PizzaLogic>('schleuder', 'Wirft im festen Takt', (game) => {
    const beat = Math.floor(game.clock.time * 60) % 40;
    return beat === 0 ? { press: ['a'] } : beat === 20 ? { press: ['b'] } : null;
  }),
];
