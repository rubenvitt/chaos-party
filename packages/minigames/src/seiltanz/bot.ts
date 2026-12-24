/**
 * Bot für den Seiltanz: hält gegen die Schieflage, läuft langsamer, wenn es wackelt, bleibt bei
 * einer Welle stehen und rüttelt, wenn die anderen gerade laufen.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  leanAhead,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { SeilLogic, type Dancer } from './logic.ts';

export class SeilBot extends KitBot<SeilLogic> {
  private stick = { x: 0, y: 0 };
  private braces = new Map<number, boolean>();

  act(game: SeilLogic): BotAction | null {
    const me = game.dancer(this.slot);
    if (!me || !this.looks()) return null;
    const { profile, rng } = this;
    this.decisions++;
    const lean = leanAhead(me, 0.35) + gaussian(rng) * profile.aimNoise * 0.3;
    this.stick.x = Math.max(-1, Math.min(1, -lean * 2.4));
    this.stick.y = this.waits(game, me) ? 0 : Math.abs(lean) > 0.62 ? 0.35 : 1;
    const press = this.shakes(game, me) ? { press: ['a'] as const } : {};
    return { stick: { ...this.stick }, ...press };
  }

  /** Bleibt stehen, wenn eine fremde Welle kommt (und er sie bemerkt). */
  private waits(game: SeilLogic, me: Dancer): boolean {
    return game.waves.some(({ by, from }) => {
      if (by === me.slot) return false;
      if (!this.braces.has(from)) {
        this.braces.set(from, this.rng.next() < this.profile.awareness);
      }
      return this.braces.get(from);
    });
  }

  private shakes(game: SeilLogic, me: Dancer): boolean {
    if (!me.shaker.ready(game.clock.time) || Math.abs(me.lean) > 0.35) return false;
    const others = game.dancers.filter((who) => who !== me && !game.hangs(who));
    const shaky = others.filter((who) => who.pace > 1 || Math.abs(who.lean) > 0.35);
    return (
      shaky.length * 2 > others.length && this.rng.next() < 0.12 + this.profile.judgement * 0.2
    );
  }
}

/** Seiltanz für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const SEIL_TANZ_ADAPTER = kitBotAdapter(SeilLogic, SeilBot, {
  apply: (game, slot, { press, stick }) => {
    if (stick) game.setStick(slot, stick.x, stick.y);
    if (press?.includes('a')) game.shake(slot);
  },
  scores: (game) => game.dancers.map(({ distance }) => Math.floor(distance)),
});

export const SEIL_TANZ_INTRUDERS = [
  kitIntruder<SeilLogic>('sturheil', 'Rennt stur geradeaus', () => ({ stick: { x: 0, y: 1 } })),
  kitIntruder<SeilLogic>('friedlich', 'Rüttelt nie', (game, _slot, normal) => {
    const stick = normal.act(game)?.stick;
    return stick ? { stick } : null;
  }),
  kitIntruder<SeilLogic>('dickkopf', 'Bleibt bei keiner Welle stehen', (game, _slot, normal) => {
    const action = normal.act(game);
    return action?.stick ? { ...action, stick: { ...action.stick, y: 1 } } : action;
  }),
];
