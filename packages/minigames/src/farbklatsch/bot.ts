/**
 * Bot für Farbklatsch: erkennt den Klecks nach seiner Reaktionszeit und antwortet. Widersprechen
 * sich Farbe und Zeichen, verwechselt er sie je nach Können öfter, nach dem Regelwechsel noch mehr.
 */
import { KitBot, kitBotAdapter, kitIntruder, type BotAction } from '@chaos-party/minigame-kit';
import { KlecksLogic, ownerOf, type Splat } from './logic.ts';

export class KlecksBot extends KitBot<KlecksLogic> {
  private judged = -1;
  private answerAt = Infinity;

  act(game: KlecksLogic): BotAction | null {
    const { splat } = game;
    const now = game.clock.time;
    if (!splat) return null;
    const { profile, rng } = this;
    this.senses.see(splat.id, splat.at);
    if (splat.id > this.judged && this.senses.noticed(splat.id, now)) {
      this.judged = splat.id;
      const thinkS = (profile.reactionMs / 1000) * (0.3 + rng.next() * 0.7);
      this.answerAt = rng.next() < profile.lapse ? Infinity : now + thinkS;
    }
    if (this.judged !== splat.id || now < this.answerAt) return null;
    this.answerAt = Infinity;
    this.decisions++;
    return { press: [this.isMine(splat) ? 'a' : 'b'] };
  }

  private isMine(splat: Splat): boolean {
    const clash = splat.color !== splat.sign;
    const doubt = this.profile.falseStart * (splat.rule === 'zeichen' ? 1.3 : 1);
    const mixedUp = clash && this.rng.next() < doubt;
    const believed = mixedUp ? (splat.rule === 'farbe' ? splat.sign : splat.color) : ownerOf(splat);
    // Reine Vertipper gibt es auch ohne Widerspruch.
    const slips = this.rng.next() < this.profile.lapse * 0.4;
    return (believed === this.slot) !== slips;
  }
}

/** Farbklatsch für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const KLECKS_BOT_ADAPTER = kitBotAdapter(KlecksLogic, KlecksBot, {
  apply: (game, slot, action) => {
    for (const button of action.press ?? []) game.answer(slot, button === 'a');
  },
});

/** Störer: sagt immer „Nicht meins“ (das stimmt meistens). */
export const KLECKS_INTRUDERS = [
  kitIntruder<KlecksLogic>('neinsager', 'Neinsager (drückt immer B)', (game) => ({
    ...(game.splat ? { press: ['b'] as const } : {}),
  })),
];
