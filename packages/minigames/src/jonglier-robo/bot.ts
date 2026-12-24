/**
 * Bot für den Jonglier-Robo: drückt zur Landung, je nach Zeitgefühl früher oder später, übersieht
 * mal einen Ball und fällt manchmal auf die Ente herein.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { JonglierLogic, type Flyer } from './logic.ts';

export class JonglierBot extends KitBot<JonglierLogic> {
  /** Je Flug: wann er drückt; `null` = gar nicht. */
  private plans = new Map<string, number | null>();

  act(game: JonglierLogic): BotAction | null {
    const me = game.juggler(this.slot);
    if (!me) return null;
    const now = game.clock.time;
    for (const flyer of me.flyers) {
      const key = `${flyer.id}/${flyer.landsAt}`;
      if (!this.plans.has(key)) this.plans.set(key, this.plan(flyer, me.flyers.length));
      const at = this.plans.get(key);
      if (at === null || at === undefined || now < at) continue;
      this.plans.set(key, null);
      if (now < me.jamUntil[flyer.hand]) continue;
      this.decisions++;
      return { press: [flyer.hand === 0 ? 'a' : 'b'] };
    }
    return null;
  }

  private plan(flyer: Flyer, busy: number): number | null {
    const { profile, rng } = this;
    if (
      flyer.duck ? rng.next() < 0.45 + profile.awareness * 0.55 : rng.next() < profile.lapse * 0.6
    ) {
      return null;
    }
    // Mehr Bälle, mehr Hektik. Die übliche Leitung (50 ms) hält er vor.
    const sd = (0.05 + profile.timingSdMs / 3000) * (0.75 + busy * 0.11);
    return flyer.landsAt + gaussian(rng) * sd;
  }
}

/** Jonglier-Robo für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const JONGLIER_BOT_ADAPTER = kitBotAdapter(JonglierLogic, JonglierBot, {
  apply: (game, slot, { press }) => {
    if (press?.includes('a')) game.grab(slot, 0);
    if (press?.includes('b')) game.grab(slot, 1);
  },
});

export const JONGLIER_INTRUDERS = [
  kitIntruder<JonglierLogic>('haemmern', 'Hämmert abwechselnd auf A und B', (game) =>
    Math.round(game.clock.time * 60) % 8 < 1
      ? { press: [Math.round(game.clock.time * 60) % 16 < 8 ? 'a' : 'b'] }
      : null,
  ),
  kitIntruder<JonglierLogic>('einhand', 'Fängt nur mit links', (game, _slot, normal) => {
    const action = normal.act(game);
    return action?.press?.includes('a') ? action : null;
  }),
];
