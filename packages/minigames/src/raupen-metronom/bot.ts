/**
 * Bot für Raupen-Metronom: hört die Ansage und tritt einen Schlag später auf die gehörte Seite.
 * Schwächere verwechseln die Seiten, bei Nacht öfter, weil nur noch der Ton hilft.
 */
import {
  TimedBot,
  kitBotAdapter,
  kitIntruder,
  pressTime,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { RaupenLogic } from './logic.ts';

export class RaupenBot extends TimedBot<RaupenLogic> {
  private heard = -1;

  act(game: RaupenLogic): BotAction | null {
    const { profile, rng } = this;
    for (const leaf of game.leaves) {
      if (leaf.id <= this.heard) continue;
      this.heard = leaf.id;
      if (rng.next() < profile.lapse) continue;
      const mixUp = (1 - profile.judgement) * (game.night ? 0.2 : 0.07);
      const other = leaf.side === 'a' ? 'b' : 'a';
      const side = rng.next() < mixUp ? other : leaf.side;
      this.plan(pressTime(leaf.at, profile, rng), { press: [side] });
    }
    return this.due(game.clock.time);
  }
}

/** Raupen-Metronom für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const RAUPEN_BOT_ADAPTER = kitBotAdapter(RaupenLogic, RaupenBot, {
  apply: (game, slot, action) => {
    for (const button of action.press ?? []) game.press(slot, button);
  },
});

/** Störer: tritt im Takt, aber immer links. */
export const RAUPEN_INTRUDERS = [
  kitIntruder<RaupenLogic>('linksrum', 'Immer links', (game, _slot, normal) =>
    normal.act(game)?.press ? { press: ['a'] } : null,
  ),
];
