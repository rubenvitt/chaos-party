/**
 * Bot für den Stelzenlauf: setzt die Stelze der Seite, zu der er kippt, sobald sich der Schritt
 * lohnt, und fängt sich früher ab, wenn es eng wird.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  leanAhead,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { StelzenLogic, STELZEN_RULES as R } from './logic.ts';

export class StelzenBot extends KitBot<StelzenLogic> {
  private plan: { at: number; leg: -1 | 1; checked: boolean } | null = null;
  /** Seine letzte Stelze: Er tippt im eigenen Takt und wartet nicht auf das Bild. */
  private last: { at: number; leg: -1 | 1 } | null = null;

  act(game: StelzenLogic): BotAction | null {
    const me = game.stilter(this.slot);
    if (!me) return null;
    if (game.down(me)) {
      this.plan = null;
      this.last = null;
      return null;
    }
    const { profile, rng } = this;
    const now = game.clock.time;
    if (!this.plan) {
      const wait = R.calmS + 0.03 + gaussian(rng) * (0.03 + profile.timingSdMs / 3000);
      const leg = this.last ? (this.last.leg === 1 ? -1 : 1) : rng.next() < 0.5 ? -1 : 1;
      this.plan = { at: (this.last?.at ?? now) + wait, leg, checked: false };
    }
    const { plan } = this;
    // Kurz vorher schaut er auf die Anzeige: Kippt es zur falschen Seite, fängt er sich ab.
    if (!plan.checked && now > plan.at - 0.08 - profile.reactionMs / 2500 && me.leg !== 0) {
      const seen = leanAhead(me, 0.12) + gaussian(rng) * (0.05 + profile.aimNoise * 0.25);
      if (Math.abs(seen) > 0.16 && rng.next() < 0.6 + profile.awareness * 0.4) {
        plan.leg = seen < 0 ? -1 : 1;
      }
      if (Math.abs(seen) > 0.45) plan.at -= 0.12;
      plan.checked = true;
    }
    if (now < plan.at) return null;
    this.decisions++;
    this.last = { at: now, leg: plan.leg };
    this.plan = null;
    return { press: [plan.leg === -1 ? 'a' : 'b'] };
  }
}

/** Stelzenlauf für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const STELZEN_BOT_ADAPTER = kitBotAdapter(StelzenLogic, StelzenBot, {
  apply: (game, slot, { press }) => {
    if (press?.includes('a')) game.tread(slot, -1);
    if (press?.includes('b')) game.tread(slot, 1);
  },
  scores: (game) => game.stilters.map(({ distance }) => Math.floor(distance)),
});

export const STELZEN_INTRUDERS = [
  kitIntruder<StelzenLogic>('sprint', 'Tippt so schnell es geht abwechselnd', (game, slot) => {
    const me = game.stilter(slot);
    if (!me || game.clock.time - me.stepAt < R.restS) return null;
    return { press: [me.leg === -1 ? 'b' : 'a'] };
  }),
  kitIntruder<StelzenLogic>('metronom', 'Tippt stur im Takt abwechselnd', (game, slot) => {
    const me = game.stilter(slot);
    if (!me || game.clock.time - me.stepAt < R.calmS) return null;
    return { press: [me.leg === -1 ? 'b' : 'a'] };
  }),
];
