/**
 * Bot für Zwölf-Uhr-Stopp: schätzt vor jeder Runde, welche Umdrehung ihm bei seinem Zeitgefühl am
 * meisten bringt. Schwächere verschätzen sich dabei öfter; wer hinten liegt, zockt eher.
 */
import {
  TimedBot,
  kitBotAdapter,
  kitIntruder,
  pressTime,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { UHR_RULES as R, UhrLogic } from './logic.ts';

export class UhrBot extends TimedBot<UhrLogic> {
  private round = -1;

  act(game: UhrLogic): BotAction | null {
    const { profile, rng } = this;
    const hand = game.hand(this.slot);
    if (hand && game.round !== this.round) {
      this.round = game.round;
      this.forgetPlans();
      const sd = profile.timingSdMs / 1000;
      const mine = game.board.get(this.slot);
      const behind = Math.max(...game.board.entries().map(({ score }) => score)) - mine;
      const value = (lap: number) => {
        const miss = (sd * 0.8 * 360) / (game.laps[lap] ?? 1);
        const luck = (rng.next() - 0.5) * 5 * (1 - profile.judgement);
        const nerve = behind > 6 ? lap * 0.6 : 0;
        return (R.worth[lap] ?? 0) * Math.max(0, 1 - miss / R.zeroDeg) + luck + nerve;
      };
      const lap = [0, 1, 2].map((n) => ({ n, v: value(n) })).sort((a, b) => b.v - a.v)[0]?.n ?? 0;
      // Verpasst er seine Zwölf, stoppt er an der nächsten.
      const late = rng.next() < profile.lapse ? 1 : 0;
      const pass = hand.passes[lap + late];
      if (pass !== undefined) this.plan(pressTime(pass, profile, rng), { press: ['a'] });
    }
    return this.due(game.clock.time);
  }
}

/** Zwölf-Uhr-Stopp für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const ZWOELF_BOT_ADAPTER = kitBotAdapter(UhrLogic, UhrBot, {
  apply: (game, slot, action) => {
    if (action.press?.includes('a')) game.stop(slot);
  },
});

/** Störer: stur immer die erste oder immer die letzte Zwölf. */
export const ZWOELF_INTRUDERS = [
  kitIntruder<UhrLogic>('angsthase', 'Immer die erste Zwölf', (game, slot, normal) => {
    normal.act(game);
    return stopAt(game, slot, 0);
  }),
  kitIntruder<UhrLogic>('zocker', 'Immer die letzte Zwölf', (game, slot, normal) => {
    normal.act(game);
    return stopAt(game, slot, 2);
  }),
];

/** Drückt mit dem Zeitfehler des normalen Bots, abgeleitet aus dem Durchgang selbst. */
function stopAt(game: UhrLogic, slot: number, lap: number): BotAction | null {
  const pass = game.hands.find((hand) => hand.slot === slot)?.passes[lap] ?? Infinity;
  const wobble = Math.sin(pass * 91.7) * 0.11;
  return game.clock.time >= pass + 0.05 + wobble ? { press: ['a'] } : null;
}
