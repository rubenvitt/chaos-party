/**
 * Bot für Autoscooter-Markt: sucht das Heck, das er am besten erreicht, setzt sich dahinter und
 * gibt Gas. Wer aufpasst, dreht dem Verfolger die Nase zu und lenkt auf Eis gegen den Schwung.
 */
import {
  KitBot,
  distance,
  gaussian,
  kitBotAdapter,
  kitIntruder,
  noisyStick,
  ramSide,
  vehicleSpeed,
  type BotAction,
  type Point,
} from '@chaos-party/minigame-kit';
import { SCOOTER_RULES, ScooterLogic, type Scooter } from './logic.ts';

const behind = (car: Scooter, gap: number): Point => ({
  x: car.x - Math.sin(car.heading) * gap,
  z: car.z - Math.cos(car.heading) * gap,
});

export class ScooterBot extends KitBot<ScooterLogic> {
  private prey: Scooter | null = null;

  act(game: ScooterLogic): BotAction | null {
    const me = game.car(this.slot);
    if (!me || !this.looks()) return null;
    const { profile, rng } = this;
    const now = game.clock.time;
    const others = game.cars.filter((car) => car !== me);
    const clever = rng.next() < profile.judgement;
    // Wer gerade nicht nachdenkt, bleibt bei dem, den er schon jagt.
    const prey = clever
      ? others.reduce((a, b) => (this.cost(game, me, b) < this.cost(game, me, a) ? b : a))
      : (this.prey ?? others[rng.int(0, others.length - 1)]);
    if (!prey) return null;
    if (prey !== this.prey) this.decisions++;
    this.prey = prey;
    const hunter = others.find((car) => {
      const near = distance(car, me) < 3.2 && ramSide(me, car) === 'hinten';
      return near && ramSide(car, me) === 'vorn' && vehicleSpeed(car).along > 1.5;
    });
    if (hunter && now >= me.safeUntil && rng.next() < profile.awareness * 0.2) {
      return this.towards(me, hunter, game.floor === 'eis');
    }
    // Wer es kann, zielt dorthin, wo der andere gleich ist.
    const lead = (profile.judgement * distance(prey, me)) / 9;
    const ahead = { ...prey, x: prey.x + prey.vx * lead, z: prey.z + prey.vz * lead };
    const open = ramSide(prey, me) === 'hinten' || distance(prey, me) > 1.8;
    const ready = now >= prey.safeUntil - 0.4 && open;
    // Von vorn bringt es nichts: erst im Bogen hinter ihn, dann mit Anlauf drauf.
    const wild = rng.next() > profile.judgement * 1.1;
    const goal = ready || wild ? ahead : this.around(me, ahead);
    return this.towards(me, goal, game.floor === 'eis');
  }

  /** Hinter ihn, an der Seite vorbei, auf der man schon ist. */
  private around(me: Scooter, prey: Scooter): Point {
    const [sin, cos] = [Math.sin(prey.heading), Math.cos(prey.heading)];
    const [dx, dz] = [me.x - prey.x, me.z - prey.z];
    if (dx * sin + dz * cos < -1.2) return behind(prey, 1);
    const side = dx * cos - dz * sin < 0 ? -1 : 1;
    const x = prey.x + cos * side * 2.3 - sin * 1.2;
    const z = prey.z - sin * side * 2.3 - cos * 1.2;
    const [limitX, limitZ] = [SCOOTER_RULES.halfX - 0.8, SCOOTER_RULES.halfZ - 0.8];
    // An der Bande ist kein Platz: dann auf der anderen Seite herum.
    if (Math.abs(x) <= limitX && Math.abs(z) <= limitZ) return { x, z };
    return { x: prey.x - cos * side * 2.3, z: prey.z + sin * side * 2.3 };
  }

  private cost(game: ScooterLogic, me: Scooter, car: Scooter): number {
    const safe = Math.max(0, car.safeUntil - game.clock.time);
    const poor = game.board.get(car.slot) < 3 ? 6 : 0;
    return distance(me, behind(car, 1.4)) + safe * 4 + poor;
  }

  private towards(me: Scooter, goal: Point, icy: boolean): BotAction {
    const { profile, rng } = this;
    const drift = icy ? profile.judgement * 0.7 : 0.1;
    const dx = goal.x - me.x - me.vx * drift;
    const dz = goal.z - me.z - me.vz * drift;
    // Neulinge: Der Daumen rutscht vom Stick, der Wagen rollt aus.
    if (rng.next() < (profile.lapse - 0.06) * 2) return { stick: { x: 0, y: 0 } };
    const wobble = gaussian(rng) * profile.aimNoise;
    return { stick: noisyStick(Math.atan2(dz, dx) + wobble, profile, rng) };
  }
}

export const SCOOTER_BOT_ADAPTER = kitBotAdapter(ScooterLogic, ScooterBot, {
  apply: (game, slot, { stick }) => {
    if (stick) game.steer(slot, stick.x, stick.y);
  },
});

export const SCOOTER_INTRUDERS = [
  kitIntruder<ScooterLogic>('kreisel', 'Dreht nur Runden', (game) => {
    const angle = game.clock.time * 1.6;
    return { stick: { x: Math.cos(angle), y: Math.sin(angle) } };
  }),
  kitIntruder<ScooterLogic>(
    'draufhalter',
    'Fährt immer auf den Nächsten zu',
    (game, slot, normal) => {
      // Schaut so oft hin wie der normale Bot: Geprüft wird die Strategie, nicht die Reaktion.
      if (!normal.act(game)) return null;
      const me = game.car(slot);
      const others = game.cars.filter((car) => car.slot !== slot);
      if (!me || others.length === 0) return null;
      const near = others.reduce((a, b) => (distance(b, me) < distance(a, me) ? b : a));
      const gap = distance(near, me) || 1;
      return { stick: { x: (near.x - me.x) / gap, y: (near.z - me.z) / gap } };
    },
  ),
];
