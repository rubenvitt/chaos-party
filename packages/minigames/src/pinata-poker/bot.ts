/**
 * Bot für Piñata-Poker: schätzt aus den Hinweisen, ob Bienen drin sind, und aus dem Schaden, ob der
 * nächste Schlag sie platzen lässt. Daraus folgt Zuhauen, Klopfen oder Ducken.
 */
import { KitBot, kitBotAdapter, kitIntruder, type BotAction } from '@chaos-party/minigame-kit';
import { PINATA_RULES as R, PinataLogic } from './logic.ts';

export class PinataBot extends KitBot<PinataLogic> {
  private beat = -1;
  private pressAt = Infinity;

  act(game: PinataLogic): BotAction | null {
    const { profile, rng } = this;
    const now = game.clock.time;
    if (game.target !== this.slot) return null;
    if (this.beat !== game.beatAt) {
      this.beat = game.beatAt;
      const from = game.beatAt + game.beatS * R.hitFrom;
      this.pressAt = from + (profile.reactionMs / 1000) * (0.6 + rng.next() * 0.7);
      if (rng.next() < profile.lapse) this.pressAt = Infinity;
    }
    if (now < this.pressAt) return null;
    this.pressAt = Infinity;
    this.decisions++;
    // Ungeübte hauen einfach drauf oder ducken sich vor Schreck.
    if (rng.next() >= profile.judgement) return rng.next() < 0.3 ? null : { press: ['a'] };
    const [duck, soft, hard] = [0, this.worth(game, false), this.worth(game, true)];
    if (duck > soft && duck > hard) return null;
    return { press: [hard > soft ? 'a' : 'b'] };
  }

  /** Erwartete Punkte dieses Schlags. */
  private worth(game: PinataLogic, hard: boolean): number {
    const { damage, points } = hard ? R.hard : R.soft;
    const { pinata } = game;
    const [min, max] = R.hang;
    const open = Math.max(1, max - Math.max(min, pinata.damage + 1) + 1);
    const burst = Math.max(0, pinata.damage + damage - Math.max(min, pinata.damage + 1) + 1) / open;
    let odds = R.bees / (1 - R.bees);
    for (const hint of pinata.hints) {
      odds *= hint === 'bienen' ? R.honest / (1 - R.honest) : (1 - R.honest) / R.honest;
    }
    const bees = odds / (1 + odds);
    const prize = (1 - bees) * game.prize('bonbons') + bees * game.prize('bienen');
    return points * (game.clock.finale ? 2 : 1) + Math.min(1, burst) * prize;
  }
}

/** Piñata-Poker für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const PINATA_BOT_ADAPTER = kitBotAdapter(PinataLogic, PinataBot, {
  apply: (game, slot, { press }) => {
    if (press?.includes('a')) game.hit(slot, true);
    else if (press?.includes('b')) game.hit(slot, false);
  },
});

const always = (id: string, label: string, button: 'a' | 'b') =>
  kitIntruder<PinataLogic>(id, label, (game, slot) => {
    return game.target === slot && game.inReach ? { press: [button] } : null;
  });

export const PINATA_INTRUDERS = [
  always('haudrauf', 'Haut immer fest zu', 'a'),
  always('klopfer', 'Klopft immer nur', 'b'),
  kitIntruder<PinataLogic>('feigling', 'Haut nur frische Piñatas', (game, slot) => {
    const safe = game.pinata.damage + R.hard.damage < R.hang[0];
    return safe && game.target === slot && game.inReach ? { press: ['a'] } : null;
  }),
];
