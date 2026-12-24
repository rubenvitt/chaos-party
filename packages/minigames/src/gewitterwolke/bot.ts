/**
 * Bot für Gewitterwolke: sammelt den lohnendsten Strahl, macht um die Wolke einen Bogen und läuft
 * aus dem Einschlagkreis, sobald er das Dunkelwerden bemerkt. Aufgeladen wartet gutes Urteil auf
 * die Führung in Reichweite, schlechtes blitzt sofort die nächste Figur.
 */
import {
  KitBot,
  distance,
  isStunned,
  kitBotAdapter,
  kitIntruder,
  stickTo,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { WOLKE_RULES as R, WolkenLogic, type Walker } from './logic.ts';

export class WolkenBot extends KitBot<WolkenLogic> {
  act(game: WolkenLogic): BotAction | null {
    const me = game.walker(this.slot);
    const now = game.clock.time;
    if (!me || isStunned(me, now) || !this.looks()) return null;
    const good = this.rng.next() < this.profile.judgement;
    const press = this.zaps(game, me, good) ? { press: ['a'] as const } : {};
    const { cloud } = game;
    let danger = false;
    if (cloud.phase === 'warn') {
      this.senses.see(-cloud.serial, now);
      danger = this.senses.noticed(-cloud.serial, now, true);
    }
    const gap = distance(me, cloud);
    if (danger && gap < R.strikeRadius + 0.5) {
      const away = { x: 2 * me.x - cloud.x + 0.01, z: 2 * me.z - cloud.z };
      // Am Rand zur Mitte hin ausweichen.
      if (Math.abs(away.x) > R.halfX) away.x = me.x * 0.5;
      if (Math.abs(away.z) > R.halfZ) away.z = me.z * 0.5;
      return { stick: stickTo(me, away, this.profile, this.rng, 0), ...press };
    }
    const options = game.rays
      .filter((ray) => {
        this.senses.see(ray.id, ray.bornAt);
        return this.senses.noticed(ray.id, now);
      })
      .map((ray) => {
        const reach = distance(me, ray);
        const rival = game.walkers.some((other) => other !== me && distance(other, ray) < reach);
        const wet = good && distance(ray, cloud) < R.strikeRadius + 0.6 ? 0.35 : 1;
        return { ray, worth: ((rival ? 0.45 : 1) * wet) / (reach + 0.8) };
      })
      .sort((a, b) => b.worth - a.worth);
    this.decisions++;
    const pick = options[good ? 0 : Math.floor(this.rng.next() * Math.min(3, options.length))];
    const to = pick?.ray ?? { x: 0, z: 0 };
    return { stick: stickTo(me, to, this.profile, this.rng, 0.2), ...press };
  }

  private zaps(game: WolkenLogic, me: Walker, good: boolean): boolean {
    if (!game.isCharged(me)) return false;
    const target = game.zapTarget(me);
    if (!target || this.rng.next() < this.profile.lapse) return false;
    if (!good) return true;
    const best = Math.max(
      ...game.walkers.filter((who) => who !== me).map((who) => game.board.get(who.slot)),
    );
    const hurry = me.chargedUntil - game.clock.time < 2.5;
    return game.board.get(target.slot) >= Math.min(best, R.zapPoints) || hurry;
  }
}

/** Gewitterwolke für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const WOLKE_BOT_ADAPTER = kitBotAdapter(WolkenLogic, WolkenBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('a')) game.zap(slot);
  },
});

/** Störer: sucht den Blitz, statt Strahlen zu sammeln. */
export const WOLKE_INTRUDERS = [
  kitIntruder<WolkenLogic>('blitzjaeger', 'Blitzjäger (läuft der Wolke nach)', (game, slot) => {
    const me = game.walker(slot);
    if (!me) return null;
    const goal = game.isCharged(me)
      ? (game.walkers.find((who) => who !== me && !isStunned(who, game.clock.time)) ?? me)
      : game.cloud;
    const gap = Math.max(0.2, distance(me, goal));
    return { stick: { x: (goal.x - me.x) / gap, y: (goal.z - me.z) / gap }, press: ['a'] };
  }),
];
