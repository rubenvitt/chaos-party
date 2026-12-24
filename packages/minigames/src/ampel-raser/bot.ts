/**
 * Bot für Ampel-Raser: Gas bei Grün, und bei Gelb eine Entscheidung, wie lange der Turbo laufen
 * soll. Gutes Urteil bremst nach einem kurzen Stück, Gierige bleiben zu lange drauf.
 */
import {
  KitBot,
  gaussian,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { AmpelLogic } from './logic.ts';

/** So lange nach dem Bemerken bleibt der Bot bei Gelb auf dem Gas (s). */
const YELLOW_S = { good: 0.3, greedy: 0.95, timid: 0 } as const;

export class AmpelBot extends KitBot<AmpelLogic> {
  private judged = -1;
  private holding = false;
  private brakeAt = Infinity;

  act(game: AmpelLogic): BotAction | null {
    const now = game.clock.time;
    this.senses.see(game.phase, game.since);
    if (game.phase > this.judged && this.senses.noticed(game.phase, now)) {
      this.judged = game.phase;
      this.decisions++;
      this.brakeAt = this.judge(game, now);
    }
    const gas = now < this.brakeAt && this.judged >= 0;
    if (gas === this.holding) return null;
    this.holding = gas;
    return gas ? { hold: ['a'] } : { release: ['a'] };
  }

  private judge(game: AmpelLogic, now: number): number {
    if (game.light === 'green') return Infinity;
    if (game.light === 'red') return now;
    const { profile, rng } = this;
    if (rng.next() < profile.lapse) return Infinity;
    const wise = rng.next() < profile.judgement;
    const nerve = YELLOW_S[wise ? 'good' : rng.next() < 0.5 ? 'greedy' : 'timid'];
    return now + Math.max(0, nerve + (gaussian(rng) * profile.timingSdMs * 1.5) / 1000);
  }
}

/** Ampel-Raser für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const AMPEL_BOT_ADAPTER = kitBotAdapter(AmpelLogic, AmpelBot, {
  apply: (game, slot, action) => {
    if (action.press?.includes('a') || action.hold?.includes('a')) game.gas(slot, true);
    if (action.press?.includes('a') || action.release?.includes('a')) game.gas(slot, false);
  },
});

/** Störer: bleibt immer auf dem Gas; bremst schon bei Gelb. */
export const AMPEL_INTRUDERS = [
  kitIntruder<AmpelLogic>('vollgas', 'Vollgas (bremst nie)', (game, slot) =>
    game.racer(slot)?.gas ? null : { hold: ['a'] },
  ),
  kitIntruder<AmpelLogic>('brav', 'Brav (fährt nur bei Grün)', (game, slot) => {
    const go = game.light === 'green' && game.clock.time > game.since + 0.4;
    const slow = game.light !== 'green' && game.clock.time > game.since + 0.4;
    if (go && !game.racer(slot)?.gas) return { hold: ['a'] };
    return slow && game.racer(slot)?.gas ? { release: ['a'] } : null;
  }),
];
