/**
 * Bot für Frisbee-Hund: probiert in Gedanken Abwurfwinkel und Lenkungen durch, wirft die lohnendste
 * Kurve und korrigiert im Flug. Fliegt die Scheibe an einem fremden Hund vorbei, fällt ein Würstchen.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { curvePoints, flyDisc, FRISBEE_RULES as R, FrisbeeLogic, type Disc } from './logic.ts';

const LOOK = 1 / 15;
const STEERS = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1] as const;

/** Punkte und kleinster Abstand zum Hund, wenn die Scheibe ab jetzt mit `steer` fliegt. */
function preview(start: Disc, steer: number, dog: { x: number; z: number }) {
  const disc = { ...start };
  let nearest = Infinity;
  for (let t = 0; t < R.flightS; t += LOOK) {
    flyDisc(disc, steer, LOOK);
    const gap = Math.hypot(dog.x - disc.x, dog.z - disc.z);
    nearest = Math.min(nearest, gap);
    if (gap < R.catchR * 0.8) {
      return { gap, points: curvePoints(Math.abs(disc.heading - disc.startHeading)) };
    }
  }
  return { gap: nearest, points: 0 };
}

export class FrisbeeBot extends KitBot<FrisbeeLogic> {
  private angle: number | null = null;
  private steer = 0;
  private throwAt = 0.5;
  private slip = 0;

  act(game: FrisbeeLogic): BotAction | null {
    const me = game.player(this.slot);
    const dog = game.dog(this.slot);
    if (!me || !dog) return null;
    const { profile, rng } = this;
    const now = game.clock.time;
    if (me.disc) {
      this.angle = null;
      if (!this.looks()) return null;
      // Im Flug nachlenken: dieselbe Richtung, aber so, dass es noch passt.
      const { disc } = me;
      const kept = STEERS.filter((steer) => steer * this.steer >= 0);
      const best = kept
        .map((steer) => ({ steer, ...preview(disc, steer, dog) }))
        .sort((a, b) => b.points - a.points || a.gap - b.gap)[0];
      const x = Math.max(-1, Math.min(1, (best?.steer ?? 0) + gaussian(rng) * profile.aimNoise));
      const bait = game.dogs.some((other) => {
        const near = Math.hypot(other.x - disc.x, other.z - disc.z) < R.smell * 0.7;
        return other !== dog && near && !game.isEating(other);
      });
      const drops = bait && now >= me.sausageAt && rng.next() < profile.judgement * 0.5;
      return { stick: { x, y: 0 }, ...(drops ? { press: ['a'] } : {}) };
    }
    if (now < me.readyAt || game.isEating(dog) || dog.moving) return { stick: { x: 0, y: 0 } };
    if (this.angle === null) {
      this.plan(me.x, dog);
      this.throwAt = now + profile.reactionMs / 1000;
      this.decisions++;
    }
    const gap = (this.angle ?? 0) + this.slip - me.aim;
    if (Math.abs(gap) > 0.06) return { stick: { x: Math.max(-1, Math.min(1, gap * 3)), y: 0 } };
    if (now < this.throwAt) return { stick: { x: 0, y: 0 } };
    return { stick: { x: this.steer, y: 0 }, press: ['a'] };
  }

  private plan(x: number, dog: { x: number; z: number }): void {
    const { profile, rng } = this;
    const plans = [];
    for (let angle = -R.maxAngle; angle <= R.maxAngle; angle += R.maxAngle / 6) {
      for (const steer of STEERS) {
        const start = { x, z: 0.4, heading: angle, startHeading: angle, thrownAt: 0 };
        plans.push({ angle, steer, ...preview(start, steer, dog) });
      }
    }
    // Wer sich weniger zutraut, nimmt eine flachere Kurve.
    const nerve = rng.next() < profile.judgement ? R.maxPoints : 2;
    const worth = (points: number) => (points <= nerve ? points : 0);
    const [best] = plans.sort((a, b) => worth(b.points) - worth(a.points) || a.gap - b.gap);
    this.angle = best?.angle ?? 0;
    this.steer = best?.steer ?? 0;
    this.slip = gaussian(rng) * profile.aimNoise * 0.5;
  }
}

/** Frisbee-Hund für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const FRISBEE_BOT_ADAPTER = kitBotAdapter(FrisbeeLogic, FrisbeeBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x);
    if (action.press?.includes('a')) game.press(slot);
  },
});

/** Wirft, sobald der Pfeil zum Hund zeigt, und lenkt im Flug mit `steer`. */
const thrower = (id: string, label: string, tilt: number, steer: number) =>
  kitIntruder<FrisbeeLogic>(id, label, (game, slot) => {
    const me = game.player(slot);
    const dog = game.dog(slot);
    if (!me || !dog) return null;
    if (me.disc) return { stick: { x: steer, y: 0 } };
    const gap = Math.atan2(dog.x - me.x, dog.z) + tilt - me.aim;
    if (Math.abs(gap) < 0.05) return { press: ['a'] };
    return { stick: { x: Math.max(-1, Math.min(1, gap * 3)), y: 0 } };
  });
export const FRISBEE_INTRUDERS = [
  thrower('gerade', 'Wirft immer gerade', 0, 0),
  thrower('kreis', 'Lenkt immer voll nach rechts', -0.4, 1),
];
