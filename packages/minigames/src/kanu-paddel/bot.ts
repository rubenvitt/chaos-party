/**
 * Bot für Kanu-Paddel: hält seinen eigenen Takt und wechselt die Seiten. Zieht das Kanu schief,
 * paddelt er auf der Seite, zu der es abdriftet; Schwächere merken das später und unruhiger.
 */
import {
  KitBot,
  gaussian,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { KanuLogic, type Blade } from './logic.ts';

export class KanuBot extends KitBot<KanuLogic> {
  private nextAt = 0.3;
  private beat = 0;

  act(game: KanuLogic): BotAction | null {
    const { profile, rng } = this;
    const canoe = game.canoe(this.slot);
    const now = game.clock.time;
    if (!canoe || now < this.nextAt) return null;
    // Starke Bots paddeln etwas schneller, aber vor allem gleichmäßiger.
    this.beat ||= 0.27 + profile.reactionMs / 7000;
    const wobble = (gaussian(rng) * profile.timingSdMs) / 1000;
    this.nextAt = now + Math.max(0.12, this.beat + wobble * 0.8);
    if (rng.next() < profile.lapse) return null;
    // Wohin zeigt das Kanu in einem Moment? Nach rechts ziehen heißt rechts paddeln (B).
    const drift = canoe.heading + canoe.side * 0.35 + gaussian(rng) * profile.aimNoise * 0.8;
    const tolerance = 0.24 + (1 - profile.awareness) * 0.35;
    const turn: Blade = canoe.blade === 'a' ? 'b' : 'a';
    const blade: Blade = Math.abs(drift) < tolerance ? turn : drift > 0 ? 'b' : 'a';
    this.decisions++;
    return { press: [blade] };
  }
}

/** Kanu-Paddel für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const KANU_BOT_ADAPTER = kitBotAdapter(KanuLogic, KanuBot, {
  apply: (game, slot, action) => {
    for (const button of action.press ?? []) game.paddle(slot, button);
  },
});

/** Störer: hämmert abwechselnd, so schnell es geht, oder wechselt stur ohne zu lenken. */
export const KANU_INTRUDERS = [
  kitIntruder<KanuLogic>('haemmern', 'Abwechselnd hämmern', (game, slot) => {
    const canoe = game.canoe(slot);
    if (!canoe || game.clock.time - canoe.strokeAt < 0.1) return null;
    return { press: [canoe.blade === 'a' ? 'b' : 'a'] };
  }),
  kitIntruder<KanuLogic>('stur', 'Sturer Wechsel ohne Lenken', (game, slot) => {
    const canoe = game.canoe(slot);
    if (!canoe || game.clock.time - canoe.strokeAt < 0.33) return null;
    return { press: [canoe.blade === 'a' ? 'b' : 'a'] };
  }),
];
