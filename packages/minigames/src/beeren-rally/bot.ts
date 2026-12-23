/**
 * Bot für Beeren-Rally: pflückt am Busch bis zu seiner Wunschmenge (gutes Urteil 5–7, schlechtes
 * irgendetwas ab 3), läuft um bemerkte Flecken herum und leert am Nest. Beeren wirft
 * er, wenn auf dem Weg vor ihm jemand läuft; gutes Urteil hält das für teuer und tut es selten.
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
import { RALLY_RULES as R, RallyLogic, type Runner } from './logic.ts';

export class RallyBot extends KitBot<RallyLogic> {
  private want = 0;
  private homeAt: number | null = null;

  act(game: RallyLogic): BotAction | null {
    const me = game.runner(this.slot);
    if (!me || !this.looks()) return null;
    const now = game.clock.time;
    if (me.basket === 0 || this.want === 0) this.want = this.plan(game);
    // Leeren braucht einen eigenen Handgriff: am Nest ankommen, bemerken, drücken.
    if (game.atNest(me) && me.basket > 0) {
      this.homeAt ??= now + (this.profile.reactionMs / 1000) * (0.4 + this.rng.next());
      if (now >= this.homeAt && this.rng.next() > this.profile.lapse) {
        this.homeAt = null;
        this.decisions++;
        return { press: ['b'], stick: this.head(game, me, { x: R.halfX, z: me.z }) };
      }
      return { stick: { x: 0, y: 0 } };
    }
    this.homeAt = null;
    const late = game.clock.remainingS < 4 && me.basket > 0;
    const full = me.basket >= this.want || (me.basket > 0 && me.x < R.bushX - 1) || late;
    const goal = full ? me.nest : { x: R.bushX + 0.8, z: me.z * 0.9 };
    const press = this.wantsThrow(game, me) ? (['a'] as const) : [];
    const picking = !full && me.x > R.bushX + 0.3;
    return { press, stick: picking ? { x: 0, y: 0 } : this.head(game, me, goal) };
  }

  /** Wunschmenge für diese Fuhre; vor dem Ziel nur noch, was fehlt. */
  private plan(game: RallyLogic): number {
    const missing = R.goal - game.board.get(this.slot);
    const good = this.rng.next() < this.profile.judgement;
    const want = good ? 5 + Math.floor(this.rng.next() * 3) : 3 + Math.floor(this.rng.next() * 6);
    return Math.min(want, good ? missing : R.capacity);
  }

  private wantsThrow(game: RallyLogic, me: Runner): boolean {
    if (me.basket < 2 || game.clock.time < me.throwReadyAt) return false;
    const target = { x: me.x + Math.sin(me.heading) * R.throwDistance, z: me.z };
    const prey = game.runners.some((r) => r !== me && distance(r, target) < 1.3);
    const mood = 0.12 + (this.profile.mischief ?? 0) * 0.4;
    return prey && this.rng.next() < mood;
  }

  /** Richtung zum Ziel, um bemerkte Flecken herum. */
  private head(game: RallyLogic, me: Runner, goal: Point): { x: number; y: number } {
    const now = game.clock.time;
    const side = Math.sign(goal.x - me.x) || 1;
    const spot = game.splats.hazards.find((hazard) => {
      this.senses.see(hazard.id, hazard.warnAt);
      const { x, z } = hazard.shape;
      const ahead = (x - me.x) * side;
      const wide = R.splatRadius + 0.3;
      const inWay = ahead > -0.5 && ahead < 2.4 && Math.abs(z - me.z) < wide;
      return inWay && this.senses.noticed(hazard.id, now, true);
    });
    if (!spot) return stickTo(me, goal, this.profile, this.rng, 0.2);
    const { x, z } = spot.shape;
    const up = z > R.halfZ - 1.6 ? -1 : z < -R.halfZ + 1.6 ? 1 : me.z >= z ? 1 : -1;
    const around = { x, z: z + up * (R.splatRadius + 0.6) };
    return stickTo(me, around, this.profile, this.rng, 0);
  }
}

/** Beeren-Rally für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const RALLY_BOT_ADAPTER = kitBotAdapter(RallyLogic, RallyBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('b')) game.empty(slot);
    if (action.press?.includes('a')) game.throwBerry(slot);
  },
});

/** Störer: trägt immer nur zwei Beeren und rennt dafür schneller. */
export const RALLY_INTRUDERS = [
  kitIntruder<RallyLogic>('sprinter', 'Sprinter (2 Beeren)', (game, slot, normal) => {
    const action = normal.act(game);
    const me = game.runner(slot);
    if (!me || me.basket < 2) return action;
    const gap = Math.max(0.01, distance(me, me.nest));
    return { press: ['b'], stick: { x: (me.nest.x - me.x) / gap, y: (me.nest.z - me.z) / gap } };
  }),
];
