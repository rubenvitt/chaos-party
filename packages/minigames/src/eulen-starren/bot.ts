/**
 * Bot für Eulen-Starren: starrt bis zu seiner Schmerzgrenze und blinzelt dann. Sieht er die Birne
 * glimmen, hält er durch, wenn es reicht, sonst blinzelt er rechtzeitig vorher.
 */
import {
  KitBot,
  gaussian,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { EULEN_RULES as R, EulenLogic } from './logic.ts';

const BLINK: BotAction = { press: ['a'] };

export class EulenBot extends KitBot<EulenLogic> {
  /** Ab dieser Trockenheit blinzelt er, neu gewürfelt nach jedem Öffnen. */
  private limit = 0.75;
  private judgedFor = -1;
  private readonly believed = new Map<number, boolean>();

  act(game: EulenLogic): BotAction | null {
    const me = game.starer(this.slot);
    const now = game.clock.time;
    if (!me || !game.isOpen(me)) return null;
    const { profile, rng } = this;
    if (this.judgedFor !== me.openAt) {
      this.judgedFor = me.openAt;
      const sleepy = rng.next() < profile.lapse * 1.5;
      this.limit = sleepy ? 2 : 0.86 + gaussian(rng) * (1 - profile.judgement) * 0.25;
    }
    const dry = game.dryness(me);
    const { glowing } = game;
    if (glowing) {
      this.senses.see(glowing.id, glowing.at);
      if (this.senses.noticed(glowing.id, now)) {
        if (!this.believed.has(glowing.id)) {
          const fooled = rng.next() < profile.falseStart;
          this.believed.set(glowing.id, glowing.real !== fooled);
        }
        if (this.believed.get(glowing.id)) {
          // Reicht es bis zum Blitz? Wenn nicht und noch Zeit ist: schnell blinzeln.
          const left = glowing.until - now;
          const holds = dry + left / game.dryS < 0.98;
          return holds || left < R.blinkS + 0.05 ? null : this.close();
        }
      }
    }
    return dry >= this.limit ? this.close() : null;
  }

  private close(): BotAction {
    this.decisions++;
    return BLINK;
  }
}

/** Eulen-Starren für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const EULEN_BOT_ADAPTER = kitBotAdapter(EulenLogic, EulenBot, {
  apply: (game, slot, action) => {
    if (action.press?.includes('a')) game.blink(slot);
  },
});

/** Störer: blinzelt nie von selbst; blinzelt vorsichtshalber ständig. */
export const EULEN_INTRUDERS = [
  kitIntruder<EulenLogic>('stur', 'Stur (blinzelt nie)', () => null),
  kitIntruder<EulenLogic>('vorsichtig', 'Vorsichtig (blinzelt früh)', (game, slot) => {
    const me = game.starer(slot);
    return me && game.dryness(me) > 0.55 ? BLINK : null;
  }),
];
