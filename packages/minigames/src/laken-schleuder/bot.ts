/**
 * Bot der Laken-Schleuder: hält A, bis das Laken unter der Bombe liegt, und lässt zum Fangen los.
 * Beim „Hopp“ einigen sich gute Bots auf die Lücke der anderen, sonst ziehen beide gleichzeitig.
 */
import {
  gaussian,
  kitBotAdapter,
  kitIntruder,
  otherSide,
  pressTime,
  TimedBot,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { SheetLogic } from './logic.ts';

export class SheetBot extends TimedBot<SheetLogic> {
  private seen = -1;
  private noticeAt = 0;
  private error = 0;
  private flung = -1;

  act(game: SheetLogic): BotAction | null {
    const { profile, rng, slot } = this;
    const { bomb } = game;
    const side = game.sideOf(slot);
    const now = game.clock.time;
    const holds = game.pulling.has(slot);
    if (bomb.state === 'held' && bomb.side === side) {
      if (this.flung !== bomb.hoppAt) {
        this.flung = bomb.hoppAt;
        const lead = this.lead(game);
        this.plan(pressTime(bomb.hoppAt + lead, profile, rng), { press: ['a'] });
      }
      if (holds) return { release: ['a'] };
      return this.due(now);
    }
    if (bomb.state === 'fly' && bomb.start !== this.seen) {
      this.seen = bomb.start;
      this.noticeAt = now + (profile.reactionMs / 1000) * (0.7 + rng.next() * 0.7);
      this.error = gaussian(rng) * profile.aimNoise * 2.6;
    }
    const watch = bomb.state === 'fly' && bomb.side === side && now >= this.noticeAt;
    const goal = watch ? bomb.to + this.error : 0;
    // Jede Person schaut selbst hin: zieht, solange das Laken auf ihrer Seite fehlt.
    const gap = (goal - game.sheets[side].at) * game.end(slot);
    const alone = game.hands(side).length === 1;
    const wants = gap > (holds ? 0.12 : 0.35) || (alone && gap > (holds ? -0.3 : 0.02));
    if (wants === holds) return null;
    if (!this.looks() && !(holds && watch && gap < -0.1)) return null;
    this.decisions++;
    return wants ? { hold: ['a'] } : { release: ['a'] };
  }

  /** So viel früher (negativ) oder später als „Hopp“ wird gezogen. */
  private lead(game: SheetLogic): number {
    const side = game.sideOf(this.slot);
    const them = game.sheets[otherSide(side)].at;
    const from = game.sheets[side].at;
    // Alle sehen dasselbe: Liegt das andere Laken gegenüber, dann weg davon.
    if (this.rng.next() > this.profile.judgement || Math.abs(them - from) > 1.7) return 0;
    const way = from > 0.6 ? -1 : from < -0.6 ? 1 : them > from ? -1 : 1;
    const alone = game.hands(side).length === 1;
    return -way * game.end(this.slot) * (alone ? 0.14 : 0.07);
  }
}

/** Laken-Schleuder für die Fairness-Prüfung (`pairHarness`). */
export const SHEET_BOT_ADAPTER = kitBotAdapter(SheetLogic, SheetBot, {
  apply: (game, slot, action) => {
    if (action.press?.includes('a') || action.hold?.includes('a')) game.press(slot);
    if (action.release?.includes('a')) game.release(slot);
    else if (action.press?.includes('a')) game.release(slot);
  },
});

/** Hält A die ganze Zeit. */
export const SHEET_INTRUDERS = [
  kitIntruder<SheetLogic>('fest', 'Lässt nie los', (game, slot) =>
    game.pulling.has(slot) ? null : { hold: ['a'] },
  ),
];
