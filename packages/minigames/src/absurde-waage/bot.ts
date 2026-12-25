/**
 * Bot für Absurde Waage: schätzt das Verhältnis der beiden Seiten mit einem Fehler, der mit seinem
 * Urteil schrumpft, und stellt sich umso weiter nach außen, je klarer ihm die Sache scheint.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { WaageLogic } from './logic.ts';

const SPOTS = [0, 1.7, 3.3, 4.6] as const;

export class WaageBot extends KitBot<WaageLogic> {
  private round = -1;
  private spot = 0;
  private thinkUntil = 0;

  act(game: WaageLogic): BotAction | null {
    const me = game.guesser(this.slot);
    if (!me || !game.loads || !this.looks()) return null;
    const now = game.clock.time;
    const { profile, rng } = this;
    if (this.round !== game.rounds.round) {
      this.round = game.rounds.round;
      this.thinkUntil = now + 0.5 + profile.reactionMs / 700 + rng.next() * 0.6;
      const guess = game.tilt + gaussian(rng) * (0.05 + (1 - profile.judgement) ** 1.5 * 2.8);
      // Mut nach Klarheit, dazu ein wenig Laune.
      const sure = Math.abs(guess) + gaussian(rng) * (1 - profile.judgement) ** 1.5 * 1.5;
      const stake = sure > 0.55 ? 3 : sure > 0.25 ? 2 : 1;
      this.spot = Math.sign(guess) * SPOTS[stake];
      this.decisions++;
    }
    if (now < this.thinkUntil || game.rounds.phase === 'loesen') return { stick: { x: 0, y: 0 } };
    const gap = this.spot - me.x;
    const x = Math.abs(gap) < 0.25 ? 0 : Math.max(-1, Math.min(1, gap / 1.4));
    return { stick: { x, y: 0 } };
  }
}

/** Absurde Waage für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const ABSURD_BOT_ADAPTER = kitBotAdapter(WaageLogic, WaageBot, {
  apply: (game, slot, { stick }) => {
    if (stick) game.setStick(slot, stick.x);
  },
});

export const ABSURD_INTRUDERS = [
  kitIntruder<WaageLogic>('mitlaeufer', 'Stellt sich zur Mehrheit der anderen', (game, slot) => {
    const me = game.guesser(slot);
    if (!me) return null;
    const others = game.guessers.filter((who) => who.slot !== slot);
    const sum = others.reduce((total, { x }) => total + x, 0);
    const to = Math.abs(sum) < 0.5 ? 0 : Math.sign(sum) * 4.6;
    return { stick: { x: Math.max(-1, Math.min(1, to - me.x)), y: 0 } };
  }),
  kitIntruder<WaageLogic>('stur', 'Setzt immer alles auf rechts', () => {
    return { stick: { x: 1, y: 0 } };
  }),
];
