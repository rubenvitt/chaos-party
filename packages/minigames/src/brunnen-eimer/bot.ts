/**
 * Bot für Brunnen-Eimer: wartet, bis der Eimer so voll ist, wie er ihn mag, dreht dann im Takt und
 * macht Pause, bevor das Seil zu laut knarzt.
 */
import { KitBot, kitBotAdapter, kitIntruder, type BotAction } from '@chaos-party/minigame-kit';
import { BRUNNEN_RULES as R, BrunnenLogic } from './logic.ts';

export class BrunnenBot extends KitBot<BrunnenLogic> {
  private want: number | null = null;
  private limit = 0;
  private nextAt = 0;

  act(game: BrunnenLogic): BotAction | null {
    const { profile, rng } = this;
    const me = game.well(this.slot);
    const now = game.clock.time;
    if (me?.state !== 'zieht') {
      this.want = null;
      return null;
    }
    if (this.want === null) {
      const cool = rng.next() < profile.judgement;
      const missing = R.barrel - game.board.get(this.slot);
      this.want = Math.min(missing, cool ? 7 + rng.next() * 1.2 : 2.5 + rng.next() * 7.3);
      this.limit = cool ? 0.7 + rng.next() * 0.06 : 0.45 + rng.next() * 0.52;
      this.nextAt = now + profile.reactionMs / 1000;
      this.decisions++;
    }
    if (now < this.nextAt || (me.depth >= 1 && me.water < this.want)) return null;
    this.nextAt = now + 0.1 + profile.reactionMs / 4000 + rng.next() * 0.05;
    if (me.strain + game.strainOf(me.water) > this.limit) {
      // Zu wenig Zeit zum Warten: lieber etwas auskippen als gar nichts oben.
      const hurry = game.clock.remainingS < me.depth * 4;
      return hurry && me.water > 4 ? { press: ['b'] } : null;
    }
    return { press: ['a'] };
  }
}

/** Brunnen-Eimer für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const BRUNNEN_BOT_ADAPTER = kitBotAdapter(BrunnenLogic, BrunnenBot, {
  apply: (game, slot, { press }) => {
    if (press?.includes('b')) game.tip(slot);
    if (press?.includes('a')) game.pull(slot);
  },
});

export const BRUNNEN_INTRUDERS = [
  kitIntruder<BrunnenLogic>('hektik', 'Kurbelt ohne Pause', () => ({ press: ['a'] })),
  kitIntruder<BrunnenLogic>('schluck', 'Holt nur kleine Schlucke', (game, slot) => {
    const well = game.well(slot);
    return well && (well.water >= 3 || well.depth < 1) ? { press: ['a'] } : null;
  }),
  kitIntruder<BrunnenLogic>('randvoll', 'Wartet auf randvoll und kurbelt durch', (game, slot) => {
    const well = game.well(slot);
    return well && (well.water >= R.bucket || well.depth < 1) ? { press: ['a'] } : null;
  }),
];
