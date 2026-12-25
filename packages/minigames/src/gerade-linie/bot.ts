/**
 * Bot für Gerade Linie: fährt von Tupfer zu Tupfer und schaut ein Stück voraus. Geübte Bots fahren
 * schneller und trotzdem ruhiger; wer schlecht zielt, geht vom Gas und kleckert trotzdem.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { LINIE_RULES as R, LinieLogic, type Pen } from './logic.ts';

export class LinieBot extends KitBot<LinieLogic> {
  private sheet = -1;
  /** Tagesform und wie eilig er es auf diesem Blech hat. */
  private readonly mood = 0.8 + this.rng.next() * 0.6;
  private hurry = 1;

  act(game: LinieLogic): BotAction | null {
    const pen = game.pen(this.slot);
    if (!pen || !this.looks()) return null;
    if (this.sheet !== pen.sheet) {
      this.sheet = pen.sheet;
      this.hurry = this.mood * (0.85 + this.rng.next() * 0.3);
      this.decisions++;
    }
    if (game.busy(pen)) return { stick: { x: 0, y: 0 } };
    const { profile, rng } = this;
    const calm = game.widthOf(pen.sheet) / R.width[0];
    const pace = Math.min(1, (0.6 + profile.judgement * 0.06) * (0.55 + calm * 0.45) * this.hurry);
    const noise = 0.42 + profile.aimNoise * 0.5;
    const angle = headTo(game, pen, 1) + gaussian(rng) * noise;
    return { stick: { x: Math.cos(angle) * pace, y: Math.sin(angle) * pace } };
  }
}

/** Richtung zum Tupfer `ahead` weiter. */
function headTo(game: LinieLogic, pen: Pen, ahead: number): number {
  const to = game.dotAt(pen.sheet, Math.min(R.dots - 1, pen.done + ahead - 1));
  return Math.atan2(to.y - pen.y, to.x - pen.x);
}

/** Gerade Linie für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const LINIE_BOT_ADAPTER = kitBotAdapter(LinieLogic, LinieBot, {
  apply: (game, slot, { stick }) => {
    if (stick) game.setStick(slot, stick.x, stick.y);
  },
});

export const LINIE_INTRUDERS = [
  kitIntruder<LinieLogic>('vollgas', 'Fährt immer mit vollem Stick', (game, _slot, normal) => {
    const action = normal.act(game);
    if (!action?.stick) return action;
    const length = Math.hypot(action.stick.x, action.stick.y) || 1;
    return { stick: { x: action.stick.x / length, y: action.stick.y / length } };
  }),
];
