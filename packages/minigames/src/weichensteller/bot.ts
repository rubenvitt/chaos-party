/**
 * Bot des Weichenstellers: schaut auf den nächsten Zug vor der eigenen Weiche und stellt sie
 * passend. Manchmal lockt ein fremder oder goldener Zug, und wer unaufmerksam ist, verwechselt ihn.
 */
import { KitBot, kitBotAdapter, kitIntruder, type BotAction } from '@chaos-party/minigame-kit';
import { RailLogic, type Junction, type Train } from './logic.ts';

const nextTrain = (game: RailLogic, at: Junction): Train | undefined =>
  game.trains.filter(({ x }) => x < at.x).sort((a, b) => b.x - a.x)[0];

export class RailBot extends KitBot<RailLogic> {
  private judged = '';
  private wants = false;

  act(game: RailLogic): BotAction | null {
    const { profile, rng } = this;
    const now = game.clock.time;
    const at = game.junction(this.slot);
    if (!at) return null;
    const train = nextTrain(game, at);
    if (!train || at.x - train.x > 4.2) return null;
    this.senses.see(train.id * 10 + at.place, now);
    if (!this.looks() || !this.senses.noticed(train.id * 10 + at.place, now)) return null;
    const key = `${String(train.id)}:${String(at.place)}`;
    if (this.judged !== key) {
      this.judged = key;
      const mine = train.owner === this.slot;
      const golden = train.owner === null;
      // Den goldenen Zug verwechselt niemand, aber wer mitdenkt, weiß, was er wert ist.
      const mixUp = !golden && rng.next() < (1 - profile.awareness) * 0.7;
      const tempted = !mine && rng.next() < (golden ? profile.judgement * 0.4 : 0.05);
      this.wants = mixUp ? !mine : mine || tempted;
    }
    if (at.open === this.wants || now < at.jamUntil) return null;
    // Wer schon knapp dran ist, schafft es vielleicht nicht mehr.
    if (at.x - train.x < game.speed * 0.05) return null;
    this.decisions++;
    return { press: ['a'] };
  }
}

export const RAIL_BOT_ADAPTER = kitBotAdapter(RailLogic, RailBot, {
  apply: (game, slot, action) => {
    if (action.press?.includes('a')) game.press(slot);
  },
});

/** Lässt die eigene Weiche immer offen und nimmt jeden Zug. */
export const RAIL_INTRUDERS = [
  kitIntruder<RailLogic>('raffzahn', 'Nimmt jeden Zug', (game, slot) => {
    const at = game.junction(slot);
    return at && !at.open && game.clock.time >= at.jamUntil ? { press: ['a'] } : null;
  }),
  kitIntruder<RailLogic>('goldgier', 'Nimmt jeden goldenen Zug', (game, slot, normal) => {
    const at = game.junction(slot);
    const train = at && nextTrain(game, at);
    if (!at || train?.owner !== null || at.x - train.x > 1.6) return normal.act(game);
    return !at.open && game.clock.time >= at.jamUntil ? { press: ['a'] } : null;
  }),
];
