/**
 * Bot für Kurbelradio: bemerkt den neuen Sender nach seiner Reaktionszeit, schätzt das Tempo und
 * regelt mit Blick auf den Zeiger nach. Schwächere schätzen gröber und regeln träger.
 */
import {
  BotThumb,
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { RadioLogic } from './logic.ts';

export class RadioBot extends KitBot<RadioLogic> {
  private readonly thumb = new BotThumb(this.profile, this.rng);
  private heard = -1;
  /** Erst wenn die Kurbel sich eingependelt hat, sagt der Zeiger etwas über das eigene Tempo. */
  private settledAt = 0;
  private pace = 0;
  private ear = 0;

  act(game: RadioLogic): BotAction | null {
    const { profile, rng } = this;
    const { station } = game;
    const now = game.clock.time;
    const speed = game.radio(this.slot)?.crank.speed ?? 0;
    this.senses.see(station.id, now);
    if (this.heard !== station.id && this.senses.noticed(station.id, now)) {
      this.heard = station.id;
      this.settledAt = now + 0.6 + profile.reactionMs / 2000;
      // Manche Sender hört man gut, manche schief.
      this.ear = gaussian(rng) * 0.14;
      this.pace = station.target * (1 + gaussian(rng) * (0.08 + profile.aimNoise * 0.7));
      this.decisions++;
    } else if (this.heard === station.id && now >= this.settledAt && this.looks()) {
      const wrong =
        station.target * (1 + this.ear) - speed + gaussian(rng) * profile.aimNoise * 0.5;
      if (Math.abs(wrong) > 0.1) this.pace += wrong * (0.3 + profile.judgement * 0.15);
    }
    return this.thumb.crank(this.pace);
  }
}

/** Kurbelradio für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const RADIO_BOT_ADAPTER = kitBotAdapter(RadioLogic, RadioBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.turn(slot, action.stick.x, action.stick.y);
  },
});

/** Störer: kurbelt mit fester Drehzahl, egal welcher Sender läuft. */
const stubborn = (id: string, label: string, speed: number) =>
  kitIntruder<RadioLogic>(id, label, (game) => {
    const angle = game.clock.time * speed * Math.PI * 2;
    return { stick: { x: Math.sin(angle), y: Math.cos(angle) } };
  });
export const RADIO_INTRUDERS = [
  stubborn('vollgas', 'Kurbelt so schnell es geht', 3),
  stubborn('mittel', 'Kurbelt immer mittel, immer rechts', 1.15),
];
