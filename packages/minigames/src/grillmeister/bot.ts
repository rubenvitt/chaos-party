/**
 * Bot für Grillmeister: sucht das Würstchen, das bei seiner Ankunft am meisten wert ist, wartet
 * daneben, bis es braun genug ist, und schnappt zu, bevor es ein anderer tut. Wer knuspriges Fleisch
 * vorbeiträgt, wird beklaut.
 */
import {
  distance,
  isStunned,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  stickTo,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { GRILL_RULES as R, GrillLogic, stufeOf, type Cook, type Sausage } from './logic.ts';

const STILL = { x: 0, y: 0 };

export class GrillBot extends KitBot<GrillLogic> {
  private goal: number | null = null;
  /** Ab dieser Bräune greift er zu. */
  private want = 0.8;

  act(game: GrillLogic): BotAction | null {
    const { profile, rng } = this;
    const me = game.cook(this.slot);
    const now = game.clock.time;
    if (!me || !this.looks() || isStunned(me, now)) return null;
    if (me.holds !== null) {
      this.goal = null;
      return { stick: stickTo(me, me.plate, profile, rng, 0.1) };
    }
    const victim = game.victimOf(me);
    if (victim && now >= me.waitUntil && this.robs(game, me, victim)) return { press: ['a'] };
    let sausage = game.sausages.find(({ id }) => id === this.goal);
    if (!sausage || !game.lies(sausage) || sausage.burntAt !== null) {
      sausage = this.choose(game, me);
      this.goal = sausage?.id ?? null;
      this.want = this.taste();
      this.decisions++;
    }
    if (!sausage) return { stick: STILL };
    const near = distance(me, sausage) < R.reach - 0.25;
    if (!near) return { stick: stickTo(me, sausage, profile, rng, 0.1) };
    const rival = game.cooks.some((other) => {
      return other !== me && other.holds === null && distance(other, sausage) < 1.7;
    });
    const enough = sausage.brown >= (rival ? this.want - 0.24 : this.want);
    if (!enough || now < me.waitUntil) return { stick: STILL };
    this.goal = null;
    return { press: ['a'], stick: STILL };
  }

  private taste(): number {
    const { profile, rng } = this;
    return rng.next() < profile.judgement ? 0.79 + rng.next() * 0.05 : 0.25 + rng.next() * 0.72;
  }

  private choose(game: GrillLogic, me: Cook): Sausage | undefined {
    const rate = (sausage: Sausage) => {
      const way = distance(me, sausage) / R.speed;
      const ripe = Math.max(way, (0.79 - sausage.brown) / game.paceOf(sausage));
      const home = distance(sausage, me.plate) / (R.speed * R.carry);
      const brown = sausage.brown + way * game.paceOf(sausage);
      if (brown >= 1) return -1;
      return Math.max(10 / (ripe + home + 0.5), stufeOf(brown).points / (way + home + 0.5));
    };
    const list = game.sausages
      .filter((sausage) => game.lies(sausage) && sausage.burntAt === null)
      .sort((a, b) => rate(b) - rate(a));
    const { profile, rng } = this;
    return rng.next() < profile.judgement ? list[0] : rng.pick(list.slice(0, 4));
  }

  private robs(game: GrillLogic, me: Cook, victim: Cook): boolean {
    // Ein Würstchen in Reichweite nähme er sonst zuerst.
    if (game.sausages.some((s) => game.lies(s) && distance(me, s) < R.reach)) return false;
    const { profile, rng } = this;
    const good = stufeOf(victim.holds ?? 0).points >= 6;
    return rng.next() < profile.awareness * (good ? 0.7 : 0.15) + (profile.mischief ?? 0) * 0.4;
  }
}

/** Grillmeister für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const GRILL_BOT_ADAPTER = kitBotAdapter(GrillLogic, GrillBot, {
  apply: (game, slot, { press, stick }) => {
    if (stick) game.setStick(slot, stick.x, stick.y);
    if (press?.includes('a')) game.grab(slot);
  },
});

export const GRILL_INTRUDERS = [
  kitIntruder<GrillLogic>('dieb', 'Klaut nur aus fremden Händen', (game, slot) => {
    const me = game.cook(slot);
    if (!me) return null;
    const toward = ({ x, z }: { x: number; z: number }) => {
      const gap = Math.max(0.1, distance(me, { x, z }));
      return { x: (x - me.x) / gap, y: (z - me.z) / gap };
    };
    if (me.holds !== null) return { stick: toward(me.plate) };
    if (game.victimOf(me)) return { press: ['a'] };
    const prey = game.cooks.find((other) => other !== me && other.holds !== null);
    return { stick: prey ? toward(prey) : STILL };
  }),
];
