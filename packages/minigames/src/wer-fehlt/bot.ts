/**
 * Bot für Wer fehlt?: merkt sich, wer da war, und prüft die vier Kandidaten nacheinander: Sitzt es
 * noch auf der Bühne? War es überhaupt dabei? Jede Prüfung kostet Zeit, Unsicheres rät er.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  recallChance,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { FEHLT_RULES as R, FehltLogic, type Choice } from './logic.ts';

const POINT = [
  { x: 0, y: 1 },
  { x: 1, y: 0 },
  { x: 0, y: -1 },
  { x: -1, y: 0 },
] as const;

export class FehltBot extends KitBot<FehltLogic> {
  private round = -1;
  private answer: Choice = 0;
  private pressAt = Infinity;
  private aimed = false;

  act(game: FehltLogic): BotAction | null {
    const { profile, rng } = this;
    const now = game.clock.time;
    if (!game.asking || game.hasChosen(this.slot)) return null;
    if (this.round !== game.rounds.round) {
      this.round = game.rounds.round;
      this.aimed = false;
      this.answer = this.think(game);
      // Kandidaten durchgehen: mehr Tiere auf der Bühne, längeres Suchen.
      const scan = (0.09 + profile.reactionMs / 9000) * (game.after.length + 4);
      const wait = profile.reactionMs / 1000 + scan + Math.abs(gaussian(rng)) * 0.35;
      this.pressAt = now + Math.min(R.askS - 0.4, wait);
      this.decisions++;
    }
    if (now < this.pressAt) return null;
    if (!this.aimed) {
      this.aimed = true;
      this.pressAt = now + 0.15;
      return { stick: POINT[this.answer] };
    }
    return { press: ['a'] };
  }

  private think(game: FehltLogic): Choice {
    const { profile, rng } = this;
    const known = recallChance(profile, game.before.length + 1.2);
    const rated = game.options.map((animal, index) => {
      // Übersieht man unterm Hut ein Tier, gilt es als verschwunden.
      const seenHere = game.after.includes(animal) && rng.next() < 0.55 + profile.awareness * 0.42;
      const was = game.before.includes(animal);
      const sure = rng.next() < known;
      const score = (seenHere ? -2 : 0) + (sure ? (was ? 1 : -1) : 0) + rng.next() * 0.5;
      return { index, score };
    });
    rated.sort((a, b) => b.score - a.score);
    return (rated[0]?.index ?? 0) as Choice;
  }
}

/** Wer fehlt? für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const FEHLT_BOT_ADAPTER = kitBotAdapter(FehltLogic, FehltBot, {
  apply: (game, slot, { press, stick }) => {
    if (stick) game.aim(slot, stick.x, stick.y);
    if (press?.includes('a')) game.choose(slot);
  },
});

export const FEHLT_INTRUDERS = [
  kitIntruder<FehltLogic>('vorschnell', 'Tippt sofort nach oben', (game) => {
    return game.asking ? { stick: { x: 0, y: 1 }, press: ['a'] } : null;
  }),
];
