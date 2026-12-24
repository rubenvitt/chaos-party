/**
 * Bot für Kühlschrank-Glück: rechnet grob nach, ob sich der nächste Happen lohnt. Wer wenig Übung
 * hat, geht nach Bauchgefühl: mal gleich, mal gar nicht.
 */
import { KitBot, kitBotAdapter, kitIntruder, type BotAction } from '@chaos-party/minigame-kit';
import { KUEHL_RULES as R, KuehlLogic } from './logic.ts';

const MEAN = R.treats.reduce((sum, value) => sum + value, 0) / R.treats.length;

export class KuehlBot extends KitBot<KuehlLogic> {
  private asked = '';
  private pressAt = 0;
  private night = -1;
  /** Mut dieser Nacht: über 1 bleibt länger, als es klug wäre. */
  private nerve = 1;

  act(game: KuehlLogic): BotAction | null {
    const { profile, rng } = this;
    const me = game.snacker(this.slot);
    const now = game.clock.time;
    if (!me?.up || game.phase !== 'waehlen' || me.choice !== null) return null;
    if (this.night !== game.night) {
      this.night = game.night;
      const cool = rng.next() < profile.judgement;
      this.nerve = cool ? 1.3 + rng.next() * 0.6 : rng.next() < 0.5 ? 0.1 : 6;
    }
    const turn = `${game.night}-${game.opened}`;
    if (this.asked !== turn) {
      this.asked = turn;
      this.pressAt = now + Math.min(1.2, profile.reactionMs / 1000 + rng.next() * 0.5);
    }
    if (now < this.pressAt) return null;
    this.decisions++;
    return { press: [this.stays(game) ? 'a' : 'b'] };
  }

  private stays(game: KuehlLogic): boolean {
    const { cards, growls } = game.rest;
    const danger = game.growls === 0 ? 0 : growls / cards;
    // Der Wecker rettet alle: Kurz vor Schluss ist Bleiben ungefährlich.
    if (danger === 0 || game.clock.remainingS < R.chooseS) return true;
    const others = game.awake.length;
    const share = (MEAN * (1 + game.night * R.nightFactor)) / Math.max(1, others * 0.8);
    const win = (1 - danger) * share;
    const lose = danger * game.bank.pot(this.slot) + game.crumbs * 0.5;
    return win * this.nerve > lose;
  }
}

/** Kühlschrank-Glück für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const KUEHL_BOT_ADAPTER = kitBotAdapter(KuehlLogic, KuehlBot, {
  apply: (game, slot, { press }) => {
    if (press?.includes('a')) game.choose(slot, 'bleiben');
    if (press?.includes('b')) game.choose(slot, 'gehen');
  },
});

export const KUEHL_INTRUDERS = [
  kitIntruder<KuehlLogic>('vielfrass', 'Bleibt immer bis zum Schluss', () => ({ press: ['a'] })),
  kitIntruder<KuehlLogic>('angsthase', 'Geht nach dem ersten Happen', (game) => {
    return { press: [game.opened > 0 ? 'b' : 'a'] };
  }),
];
