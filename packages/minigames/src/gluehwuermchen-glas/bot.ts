/**
 * Bot für Glühwürmchen-Glas: sammelt das nächste bemerkte Würmchen (gern eins auf dem Heimweg),
 * bis das Glas voll genug ist, und trägt es heim. Gutes Urteil nimmt sich ein volles Glas vor,
 * schlechtes irgendeine Menge. Eine nahe Motte wehrt er mit dem Deckel ab, wenn er sie bemerkt.
 */
import {
  KitBot,
  distance,
  kitBotAdapter,
  kitIntruder,
  stickTo,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { GLAS_RULES as R, GlasLogic, type Collector } from './logic.ts';

export class GlasBot extends KitBot<GlasLogic> {
  private goal = 0;
  private trip = -1;

  act(game: GlasLogic): BotAction | null {
    const me = game.collector(this.slot);
    if (!me || !this.looks()) return null;
    const now = game.clock.time;
    const lid = this.wantsLid(game, me, now) ? { press: ['a'] as const } : {};
    const score = game.board.get(this.slot);
    if (this.trip !== score) {
      this.trip = score;
      const good = this.rng.next() < this.profile.judgement;
      this.goal = good ? 6 + Math.floor(this.rng.next() * 3) : 3 + Math.floor(this.rng.next() * 6);
    }
    const home = distance(me, me.nest) / R.speed;
    const late = game.clock.remainingS < home + 0.5 + this.profile.reactionMs / 1000;
    if (me.jar >= this.goal || (late && me.jar > 0)) {
      return { ...lid, stick: stickTo(me, me.nest, this.profile, this.rng) };
    }
    const rival = (at: { x: number; z: number }) =>
      game.collectors.some((other) => other !== me && distance(other, at) < distance(me, at));
    const options = game.worms
      .filter((worm) => {
        const id = worm.id + worm.serial * 100;
        this.senses.see(id, worm.backAt);
        return game.isOut(worm) && this.senses.noticed(id, now);
      })
      .map((worm) => ({
        worm,
        cost: distance(me, worm) + (me.jar / 14) * distance(worm, me.nest) + (rival(worm) ? 2 : 0),
      }))
      .sort((a, b) => a.cost - b.cost);
    const careful = this.rng.next() < this.profile.judgement;
    const pick = options[careful ? 0 : Math.min(options.length - 1, 2)];
    this.decisions++;
    return pick ? { ...lid, stick: stickTo(me, pick.worm, this.profile, this.rng, 0) } : lid;
  }

  private wantsLid(game: GlasLogic, me: Collector, now: number): boolean {
    if (me.jar < R.glowFrom || now < me.lidReadyAt) return false;
    const moth = game.moths.find((m) => m.target === me.slot && distance(m, me) < 1.7);
    if (!moth) return false;
    const id = 100_000 + moth.id * 1000 + Math.floor(moth.fleeUntil * 10);
    this.senses.see(id, now);
    return this.senses.noticed(id, now, true);
  }
}

/** Glühwürmchen-Glas für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const GLAS_BOT_ADAPTER = kitBotAdapter(GlasLogic, GlasBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('a')) game.closeLid(slot);
  },
});

/** Störer für den Eindringling-Test: trägt jedes Würmchen einzeln heim. */
export const GLAS_INTRUDERS = [
  kitIntruder<GlasLogic>('hamster', 'Hamster (trägt ab 2 heim)', (game, slot, normal) => {
    const action = normal.act(game);
    const me = game.collector(slot);
    if (!action || !me || me.jar < 2) return action;
    const gap = Math.max(0.01, distance(me, me.nest));
    return { stick: { x: (me.nest.x - me.x) / gap, y: (me.nest.z - me.z) / gap } };
  }),
];
