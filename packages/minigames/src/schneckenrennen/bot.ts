/**
 * Bot für Schneckenrennen: kriecht, schätzt am Schatten, wann es pickt, und zieht sich kurz vorher
 * ein. Wer unsicher ist, nimmt mehr Reserve und kullert dafür kürzer.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  reactionSample,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { SchneckenLogic } from './logic.ts';

export class SchneckenBot extends KitBot<SchneckenLogic> {
  private crawling = false;
  private hiding = false;
  private plan: { id: number; hideAt: number } | null = null;
  private outAt = 0;

  act(game: SchneckenLogic): BotAction | null {
    const { profile, rng } = this;
    const now = game.clock.time;
    if (!this.crawling) {
      this.crawling = true;
      return { hold: ['a'] };
    }
    const bird = game.birds.find(({ slot }) => slot === this.slot);
    if (this.hiding) {
      if (bird) this.outAt = now + reactionSample(rng, profile.reactionMs) / 1000;
      else if (now >= this.outAt) {
        this.hiding = false;
        return { release: ['b'] };
      }
      return null;
    }
    if (!bird) return null;
    if (this.plan?.id !== bird.id) {
      const slip = gaussian(rng) * (0.06 + profile.timingSdMs / 450);
      const reserve = 0.2 + profile.timingSdMs / 420;
      const notices = now + reactionSample(rng, profile.reactionMs) / 1000;
      const lapse = rng.next() < profile.lapse ? 9 : 0;
      this.plan = { id: bird.id, hideAt: Math.max(notices, bird.at - reserve + slip) + lapse };
    }
    if (now < this.plan.hideAt) return null;
    this.decisions++;
    this.hiding = true;
    this.outAt = now + 1;
    return { hold: ['b'] };
  }
}

/** Schneckenrennen für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const SCHNECKEN_BOT_ADAPTER = kitBotAdapter(SchneckenLogic, SchneckenBot, {
  apply: (game, slot, { hold, press, release }) => {
    if (hold?.includes('a') || press?.includes('a')) game.crawl(slot, true);
    if (hold?.includes('b') || press?.includes('b')) game.hide(slot, true);
    if (press?.includes('b') || release?.includes('b')) game.hide(slot, false);
    if (release?.includes('a')) game.crawl(slot, false);
  },
});

export const SCHNECKEN_INTRUDERS = [
  kitIntruder<SchneckenLogic>('mutig', 'Zieht sich nie ein', () => ({ hold: ['a'] })),
  kitIntruder<SchneckenLogic>('aengstlich', 'Versteckt sich beim ersten Schatten', (game, slot) =>
    game.birds.some((bird) => bird.slot === slot)
      ? { hold: ['a', 'b'] }
      : { hold: ['a'], release: ['b'] },
  ),
];
