/**
 * Bot für Pilzpflücker: sucht den Pilz mit dem besten Ertrag je Zeit, stellt sich daneben und
 * wartet auf die große Stufe, solange kein anderer näher rückt. Wie lange er einem wackelnden
 * Pilz traut, sieht er nicht; er nimmt ihn nach seiner Reaktionszeit. Fliegenpilze tritt er an,
 * wenn jemand anders daneben steht, und Wolken meidet er, wenn er sie bemerkt.
 */
import {
  KitBot,
  distance,
  kitBotAdapter,
  kitIntruder,
  nearestWithin,
  stickTo,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { PILZ_RULES as R, PilzLogic, type Mushroom, type Picker } from './logic.ts';

const STILL = { x: 0, y: 0 };

export class PilzBot extends KitBot<PilzLogic> {
  private target: number | null = null;

  act(game: PilzLogic): BotAction | null {
    const me = game.picker(this.slot);
    const now = game.clock.time;
    if (!me || !this.looks() || now < me.busyUntil) return null;
    const cloud = game.clouds.hazards.find((hazard) => {
      this.senses.see(-hazard.id, hazard.warnAt);
      const near = distance(hazard.shape, me) < R.cloudRadius + 0.4;
      return near && this.senses.noticed(-hazard.id, now, true);
    });
    if (cloud) {
      const away = { x: 2 * me.x - cloud.shape.x + 0.01, z: 2 * me.z - cloud.shape.z };
      return { stick: stickTo(me, away, this.profile, this.rng, 0) };
    }
    const known = game.shrooms.filter((shroom) => {
      this.senses.see(shroom.id, shroom.bornAt);
      return !shroom.lit && this.senses.noticed(shroom.id, now);
    });
    const prank = known.some((s) => s.toadstool && this.pranks(game, me, s));
    if (prank) return { press: ['a'], stick: STILL };
    let goal = known.find((shroom) => shroom.id === this.target && !shroom.toadstool);
    if (!goal || this.rng.next() < 0.12) {
      goal = this.choose(game, me, known);
      this.target = goal?.id ?? null;
      this.decisions++;
    }
    if (!goal) return { stick: STILL };
    if (distance(me, goal) > R.reach - 0.25) {
      const snack = nearestWithin(game.shrooms, me, R.reach, (s) => !s.lit);
      // Im Vorbeigehen mitnehmen, was schon etwas zählt.
      if (snack && !snack.toadstool && game.stage(snack) > 0) {
        const press = this.rng.next() < this.profile.judgement ? (['a'] as const) : [];
        return { press, stick: stickTo(me, goal, this.profile, this.rng, 0) };
      }
      return { stick: stickTo(me, goal, this.profile, this.rng, 0) };
    }
    // Steht der Fliegenpilz näher, träfe der Griff ihn.
    const nearest = nearestWithin(game.shrooms, me, R.reach, (s) => !s.lit);
    if (nearest !== goal) return { stick: stickTo(me, goal, this.profile, this.rng, 0.1) };
    return { stick: STILL, ...(this.takes(game, me, goal) ? { press: ['a'] as const } : {}) };
  }

  /** Jetzt pflücken? Groß immer; kleiner nur, wenn jemand anders gleich da ist. */
  private takes(game: PilzLogic, me: Picker, goal: Mushroom): boolean {
    if (this.rng.next() < this.profile.lapse) return false;
    const stage = game.stage(goal);
    const rival = game.pickers.some((p) => p !== me && distance(p, goal) < R.reach + 0.5);
    if (stage === 2 || (rival && stage === 1)) return true;
    return this.rng.next() > 0.5 + this.profile.judgement / 2;
  }

  private pranks(game: PilzLogic, me: Picker, shroom: Mushroom): boolean {
    if (distance(me, shroom) > R.reach || nearestWithin(game.shrooms, me, R.reach) !== shroom) {
      return false;
    }
    const near = game.pickers.some((p) => p !== me && distance(p, shroom) < R.cloudRadius);
    return near && this.rng.next() < 0.1 + (this.profile.mischief ?? 0) / 2;
  }

  private choose(game: PilzLogic, me: Picker, known: readonly Mushroom[]): Mushroom | undefined {
    const now = game.clock.time;
    const rated = known
      .filter((shroom) => !shroom.toadstool)
      .map((shroom) => {
        const walk = distance(me, shroom) / R.speed;
        const ripeIn = Math.max(0, shroom.bornAt + R.growS[0] + R.growS[1] - now);
        const rivals = game.pickers.filter((p) => p !== me);
        const rival = Math.min(9, ...rivals.map((p) => distance(p, shroom) / R.speed));
        const late = game.stage(shroom) === 2 && walk > 0.9 ? 2 : 0;
        const time = Math.max(walk, ripeIn) + 0.6 + late + (rival < walk ? 1.5 : 0);
        return { shroom, time };
      })
      .sort((a, b) => a.time - b.time);
    const good = this.rng.next() < this.profile.judgement;
    return rated[good ? 0 : Math.floor(this.rng.next() * rated.length)]?.shroom;
  }
}

/** Pilzpflücker für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const PILZ_BOT_ADAPTER = kitBotAdapter(PilzLogic, PilzBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('a')) game.pick(slot);
  },
});

/** Störer: pflückt jeden Pilz sofort, egal wie klein. */
export const PILZ_INTRUDERS = [
  kitIntruder<PilzLogic>('hastig', 'Hastig (pflückt sofort)', (game, slot, normal) => {
    const action = normal.act(game);
    const me = game.picker(slot);
    const near = me && nearestWithin(game.shrooms, me, R.reach, (s) => !s.lit);
    return near && !near.toadstool ? { ...action, press: ['a'] } : action;
  }),
];
