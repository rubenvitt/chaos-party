/**
 * Bot für Tierfoto: sieht sein Tier loslaufen, schätzt, wann es in der Mitte ist, und plant den
 * Auslöser mit seinem Zeitfehler. Aufmerksame verzichten, wenn ein Fotobomber im Weg wäre.
 */
import {
  TimedBot,
  kitBotAdapter,
  kitIntruder,
  pressTime,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { FotoLogic, centredAt, positionAt, type Animal } from './logic.ts';

export class FotoBot extends TimedBot<FotoLogic> {
  private judged = -1;
  private aim: { readonly animal: Animal; readonly at: number } | null = null;

  act(game: FotoLogic): BotAction | null {
    const me = game.photographer(this.slot);
    const now = game.clock.time;
    const model = game.animals.find((animal) => animal.owner === this.slot && !animal.shot);
    if (!me || me.film <= 0) return null;
    if (model && model.id !== this.judged && Math.abs(positionAt(model, now)) < 6) {
      this.judged = model.id;
      this.prepare(game, model);
    }
    const action = this.due(now);
    if (!action || !this.aim) return action;
    // Letzter Blick vor dem Auslösen: Steht jemand im Bild?
    const spoiled = game.isBombed(this.aim.animal, now);
    const careful = this.rng.next() < this.profile.awareness;
    this.aim = null;
    return spoiled && careful ? null : action;
  }

  private prepare(game: FotoLogic, model: Animal): void {
    const { profile, rng } = this;
    this.forgetPlans();
    this.aim = null;
    if (rng.next() < profile.lapse) return;
    const chances = centredAt(model);
    const clear = chances.filter((at) => !game.isBombed(model, at));
    const wise = rng.next() < profile.judgement;
    const at = (wise ? clear[0] : undefined) ?? chances[0];
    if (at === undefined) return;
    this.aim = { animal: model, at };
    this.plan(pressTime(at, profile, rng), { press: ['a'] });
  }
}

/** Tierfoto für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const FOTO_BOT_ADAPTER = kitBotAdapter(FotoLogic, FotoBot, {
  apply: (game, slot, action) => {
    if (action.press?.includes('a')) game.shoot(slot);
  },
});

/** Störer: drückt ab, sobald das eigene Tier irgendwo im Rahmen ist. */
export const FOTO_INTRUDERS = [
  kitIntruder<FotoLogic>('knipser', 'Knipser (sobald im Rahmen)', (game, slot) => {
    const model = game.animals.find((animal) => animal.owner === slot && !animal.shot);
    const x = model ? Math.abs(positionAt(model, game.clock.time - 0.25)) : 9;
    return x < 1.4 ? { press: ['a'] } : null;
  }),
];
