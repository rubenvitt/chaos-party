/**
 * Bot für Henne im Schlaf: schleicht umso leiser, je unruhiger die Henne wird, und bleibt beim
 * Blinzeln stehen, wenn er es merkt. Wie viele Eier er auf einmal nimmt, ist Mutprobe.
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
import { HENNE_RULES as R, HenneLogic, type Thief } from './logic.ts';

const STILL = { x: 0, y: 0 };
const HEN = { x: 0, z: 0 };

export class HenneBot extends KitBot<HenneLogic> {
  private want: number | null = null;

  act(game: HenneLogic): BotAction | null {
    const { profile, rng } = this;
    const me = game.thief(this.slot);
    const now = game.clock.time;
    if (!me || isStunned(me, now)) return null;
    if (game.hen !== 'schlaf') {
      this.senses.see(game.stirredAt, now);
      if (this.senses.noticed(game.stirredAt, now)) {
        const left = game.stirredAt + R.blinkS - now;
        const way = distance(me, me.nest) - R.nestReach;
        // Das Nest ist noch zu schaffen: letzter Spurt.
        const margin = 0.08 + profile.timingSdMs * 0.004;
        const speed = R.speed * (1 - game.eggs(this.slot) * R.carry);
        const heavy = game.eggs(this.slot) >= (this.want ?? 3);
        const dash = heavy && game.hen === 'blinzeln' && way > 0 && way / speed < left - margin / 2;
        // Wer die Ruhe weghat, geht noch weiter und bleibt erst im letzten Moment stehen.
        if (left < margin || dash || rng.next() > profile.judgement) {
          return { stick: dash ? stickTo(me, me.nest, profile, rng, 0.1) : STILL };
        }
      }
    }
    if (!this.looks()) return null;
    const eggs = game.eggs(this.slot);
    if (eggs === 0 && !game.atHen(me)) this.want = null;
    this.want ??= this.greed();
    const left = game.clock.remainingS;
    const home = R.nestAt / (R.speed * 0.6) + 0.4;
    if (eggs < this.want && (left > home || eggs === 0)) {
      if (!game.atHen(me)) return { stick: this.sneak(game, me, HEN) };
      if (now < me.waitUntil - R.eagerS * 0.8) return { stick: STILL };
      // Kurz vor dem Aufwachen lieber mit dem gehen, was man hat.
      if (eggs > 0 && eggs > 2 && game.unrest > 0.95 && rng.next() < profile.judgement)
        this.want = eggs;
      this.decisions++;
      return { press: ['a'], stick: STILL };
    }
    return { stick: this.sneak(game, me, me.nest) };
  }

  private greed(): number {
    const { profile, rng } = this;
    return rng.next() < profile.judgement ? 4 : rng.int(1, 5);
  }

  private sneak(game: HenneLogic, me: Thief, goal: { x: number; z: number }) {
    const { profile, rng } = this;
    const careful = rng.next() < profile.judgement;
    // Leise sein muss vor allem, wer bisher der Lauteste war.
    const rivals = game.thieves.filter((other) => other !== me).map(({ noise }) => noise);
    const loud = me.noise * 1.15 > Math.max(0.1, ...rivals);
    const pace = careful ? (loud ? 0.62 : 0.88) : 1;
    const stick = stickTo(me, goal, profile, rng, 0.1);
    return { x: stick.x * pace, y: stick.y * pace };
  }
}

/** Henne im Schlaf für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const HENNE_BOT_ADAPTER = kitBotAdapter(HenneLogic, HenneBot, {
  apply: (game, slot, { press, stick }) => {
    if (stick) game.setStick(slot, stick.x, stick.y);
    if (press?.includes('a')) game.take(slot);
  },
});

const toward = (me: Thief, goal: { x: number; z: number }) => {
  const [dx, dz] = [goal.x - me.x, goal.z - me.z];
  const gap = Math.max(0.1, Math.hypot(dx, dz));
  return { x: dx / gap, y: dz / gap };
};

/** Rennt ohne Rücksicht und holt so viele Eier je Weg. */
const racer = (id: string, label: string, eggs: number) =>
  kitIntruder<HenneLogic>(id, label, (game, slot) => {
    const me = game.thief(slot);
    if (!me) return null;
    if (game.eggs(slot) >= eggs) return { stick: toward(me, me.nest) };
    return game.atHen(me) ? { press: ['a'], stick: STILL } : { stick: toward(me, HEN) };
  });

export const HENNE_INTRUDERS = [
  racer('renner', 'Rennt für jedes Ei einzeln', 1),
  racer('vollgas', 'Rennt immer mit vier Eiern', 4),
];
