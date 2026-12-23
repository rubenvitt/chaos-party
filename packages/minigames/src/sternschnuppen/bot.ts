/**
 * Bot für Sternschnuppen: läuft zum Landepunkt des lohnendsten bemerkten Funkens, den er noch
 * erreicht, und meidet bemerkte Schatten. Ohne Funken stellt er sich neben den nächsten
 * Einschlag; schlechtes Urteil läuft irgendeinem Funken hinterher.
 */
import {
  KitBot,
  distance,
  kitBotAdapter,
  kitIntruder,
  stickTo,
  type BotAction,
  type Point,
} from '@chaos-party/minigame-kit';
import { STERN_RULES as R, SternLogic, type Gazer } from './logic.ts';

export class SternBot extends KitBot<SternLogic> {
  act(game: SternLogic): BotAction | null {
    const me = game.gazer(this.slot);
    if (!me || !this.looks()) return null;
    const now = game.clock.time;
    const known = game.stars.hazards.filter((star) => {
      this.senses.see(-star.id, star.warnAt);
      return star.phase === 'warn' && this.senses.noticed(-star.id, now, true);
    });
    const radius = (star: { kind: string }) =>
      star.kind === 'gross' ? R.bigRadius : R.smallRadius;
    const above = known.find((star) => distance(star.shape, me) < radius(star) + 0.15);
    if (above) {
      const away = { x: 2 * me.x - above.shape.x + 0.01, z: 2 * me.z - above.shape.z };
      return { stick: stickTo(me, away, this.profile, this.rng, 0) };
    }
    const good = this.rng.next() < this.profile.judgement;
    this.decisions++;
    const goal = this.spark(game, me, now, good);
    if (goal) return { stick: stickTo(me, goal, this.profile, this.rng, 0.25) };
    const next = known.sort((a, b) => distance(a.shape, me) - distance(b.shape, me))[0];
    if (!next) return { stick: { x: 0, y: 0 } };
    const gap = Math.max(0.1, distance(next.shape, me));
    const stand = radius(next) + 0.7;
    const wait = {
      x: next.shape.x + ((me.x - next.shape.x) / gap) * stand,
      z: next.shape.z + ((me.z - next.shape.z) / gap) * stand,
    };
    return { stick: stickTo(me, wait, this.profile, this.rng, 0.3) };
  }

  private spark(game: SternLogic, me: Gazer, now: number, good: boolean): Point | undefined {
    const options = game.sparks
      .filter((spark) => {
        this.senses.see(spark.id, spark.hop === 0 ? spark.hopAt : now);
        return this.senses.noticed(spark.id, now);
      })
      .map((spark) => {
        const left = spark.hopAt + R.hopS - now;
        const walk = distance(me, spark.to) / R.speed;
        const last = spark.hop >= R.points.length - 1;
        const reachable = walk < left + 0.1;
        // Zu spät für diesen Hüpfer: dorthin, wo der nächste landet.
        const later = { x: spark.to.x + spark.dirX * R.hopM, z: spark.to.z + spark.dirZ * R.hopM };
        const to = reachable || !good ? spark.to : later;
        const value = reachable
          ? (R.points[spark.hop] ?? 1)
          : last
            ? 0
            : (R.points[spark.hop + 1] ?? 0);
        const rival = game.gazers.some((g) => g !== me && distance(g, to) < distance(me, to));
        return { to, worth: (value * (rival ? 0.5 : 1)) / (distance(me, to) / R.speed + 0.5) };
      })
      .sort((a, b) => b.worth - a.worth);
    return options[good ? 0 : Math.floor(this.rng.next() * options.length)]?.to;
  }
}

/** Sternschnuppen für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const STERN_BOT_ADAPTER = kitBotAdapter(SternLogic, SternBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
  },
});

/** Störer: läuft immer zum nächsten Schatten und nimmt das Versengen in Kauf. */
export const STERN_INTRUDERS = [
  kitIntruder<SternLogic>('schatten', 'Schattenläufer', (game, slot) => {
    const me = game.gazer(slot);
    const star = game.stars.hazards[0];
    if (!me || !star) return { stick: { x: 0, y: 0 } };
    const gap = Math.max(0.1, distance(star.shape, me));
    return { stick: { x: (star.shape.x - me.x) / gap, y: (star.shape.z - me.z) / gap } };
  }),
];
