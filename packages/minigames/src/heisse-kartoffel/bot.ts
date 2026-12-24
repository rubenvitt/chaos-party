/**
 * Bot für Heiße Kartoffel: entscheidet bei jeder Kartoffel, bis zu welcher Stufe er wartet, und
 * gibt sie im nächsten Glühen weiter, das er bemerkt. Hektische drücken auch mal im Dunkeln.
 */
import { KitBot, kitBotAdapter, kitIntruder, type BotAction } from '@chaos-party/minigame-kit';
import { KartoffelLogic, type Potato } from './logic.ts';

const PASS: BotAction = { press: ['a'] };

export class KartoffelBot extends KitBot<KartoffelLogic> {
  /** Schlüssel „Kartoffel + Hand“ → Stufe, ab der er loswerden will. */
  private wish = { key: '', level: 1 };
  private judged = -1;
  private pressAt = Infinity;

  act(game: KartoffelLogic): BotAction | null {
    const me = game.cook(this.slot);
    const now = game.clock.time;
    const potato = game.held(this.slot)[0];
    if (!me || !potato || now < Math.max(me.burnUntil, me.sootUntil)) return null;
    this.decide(game, potato);
    if (now >= this.pressAt) {
      this.pressAt = Infinity;
      this.decisions++;
      return PASS;
    }
    const { profile, rng } = this;
    // Jeden Wechsel zwischen dunkel und glühend einmal beurteilen.
    const change = Math.round(potato.changedAt * 1000);
    if (change <= 0 || change === this.judged) return null;
    this.senses.see(change, potato.changedAt);
    if (!this.senses.noticed(change, now)) return null;
    this.judged = change;
    if (game.level(potato) < this.wish.level || rng.next() < profile.lapse) return null;
    const hasty = rng.next() < profile.falseStart * 0.7;
    if (potato.glowing || hasty) this.pressAt = now;
    return null;
  }

  private decide(game: KartoffelLogic, potato: Potato): void {
    const key = `${String(potato.id)}:${String(game.board.get(this.slot))}`;
    if (this.wish.key === key) return;
    this.pressAt = Infinity;
    const { profile, rng } = this;
    const now = game.level(potato);
    // Gutes Urteil: eine Stufe mitnehmen, solange sie jung ist, sonst weg damit.
    const wise = now < 3 ? 3 : now;
    const rash = now + Math.floor(rng.next() * 3);
    this.wish = { key, level: rng.next() < profile.judgement ? wise : Math.min(5, rash) };
  }
}

/** Heiße Kartoffel für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const KARTOFFEL_BOT_ADAPTER = kitBotAdapter(KartoffelLogic, KartoffelBot, {
  apply: (game, slot, action) => {
    if (action.press?.includes('a')) game.pass(slot);
  },
});

/** Störer: sofort weg damit; behält sie bis zur höchsten Stufe. */
export const KARTOFFEL_INTRUDERS = [
  kitIntruder<KartoffelLogic>('sofort', 'Sofort weg damit', (game, slot) => {
    const hot = game.held(slot).some((potato) => potato.glowing);
    return hot ? PASS : null;
  }),
  kitIntruder<KartoffelLogic>('gierig', 'Gierig (wartet auf Stufe 5)', (game, slot) => {
    const hot = game.held(slot).some((potato) => potato.glowing && game.level(potato) >= 5);
    return hot ? PASS : null;
  }),
];
