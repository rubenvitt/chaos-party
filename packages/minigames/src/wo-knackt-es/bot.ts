/**
 * Bot für Wo knackt es?: schließt aus dem Zucken der Farne auf den Ursprung, mit jeder Welle etwas
 * genauer. Mit schlechtem Urteil läuft er eine Zeit lang dem Echo nach.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  steerAim,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { KNACK_RULES as R, KnackLogic } from './logic.ts';

export class KnackBot extends KitBot<KnackLogic> {
  private round = -1;
  private heard = 0;
  private fooled = false;
  private guess: { x: number; y: number } | null = null;

  act(game: KnackLogic): BotAction | null {
    const lamp = game.lamp(this.slot);
    if (!lamp || game.rounds.phase !== 'fragen' || !this.looks()) return null;
    const { profile, rng } = this;
    if (this.round !== game.rounds.round) {
      this.round = game.rounds.round;
      this.heard = 0;
      this.guess = null;
      this.fooled = game.echo !== null && rng.next() > 0.35 + profile.judgement * 0.62;
    }
    // Erst wenn eine Welle durch ist, weiß er wieder mehr.
    const heard = game.heard + (game.rounds.since(game.clock.time) % R.repeatS > 1 ? 1 : 0);
    if (heard > this.heard) {
      this.heard = heard;
      this.decisions++;
      const from = this.fooled && game.echo ? game.echo : game.origin;
      const blur = (0.35 + (1 - profile.judgement) * 3.6) / Math.sqrt(heard);
      this.guess = { x: from.x + gaussian(rng) * blur, y: from.z + gaussian(rng) * blur };
    }
    if (!this.guess) return { stick: { x: 0, y: 0 } };
    return { stick: steerAim(lamp, this.guess, profile, rng) };
  }
}

/** Wo knackt es? für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const KNACK_BOT_ADAPTER = kitBotAdapter(KnackLogic, KnackBot, {
  apply: (game, slot, { stick }) => {
    if (stick) game.setStick(slot, stick.x, stick.y);
  },
});

export const KNACK_INTRUDERS = [
  kitIntruder<KnackLogic>('schatten', 'Schiebt seine Lampe der führenden nach', (game, slot) => {
    const lamp = game.lamp(slot);
    const others = game.lamps.filter((other) => other.slot !== slot);
    others.sort((a, b) => game.board.get(b.slot) - game.board.get(a.slot));
    const [to] = others;
    if (!lamp || !to) return null;
    const gap = Math.max(0.5, Math.hypot(to.x - lamp.x, to.y - lamp.y));
    return { stick: { x: (to.x - lamp.x) / gap, y: (to.y - lamp.y) / gap } };
  }),
  kitIntruder<KnackLogic>('mitte', 'Lässt die Lampe in der Mitte stehen', () => null),
];
