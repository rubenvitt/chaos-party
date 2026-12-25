/**
 * Bot von Schafe ins Gatter: stellt sich hinter ein Schaf (vom Tor aus gesehen) und schiebt es
 * langsam zum Tor. Schwächere rennen öfter und stehen schief dahinter.
 */
import {
  bestOf,
  clampToRect,
  distance,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  stickTo,
  type BotAction,
  type Point,
} from '@chaos-party/minigame-kit';
import { FLOCK_RULES as R, FlockLogic, type Sheep, type Shepherd } from './logic.ts';

const GATE = { x: R.gateX + 0.6, z: 0 } as const;

export class FlockBot extends KitBot<FlockLogic> {
  private target = -1;
  private until = 0;

  act(game: FlockLogic): BotAction | null {
    if (!this.looks()) return null;
    const { profile, rng } = this;
    const me = game.shepherd(this.slot);
    const now = game.clock.time;
    if (!me) return null;
    let sheep = game.sheep.find(({ id }) => id === this.target);
    if (!sheep || now > this.until) {
      sheep = bestOf(game.sheep, (one) => this.worth(game, me, one));
      this.target = sheep?.id ?? -1;
      this.until = now + 5;
      this.decisions++;
    }
    if (!sheep) return { stick: { x: 0, y: 0 } };
    if (sheep.black) return this.lure(me, sheep);
    const way = distance(sheep, GATE) || 1;
    const back: Point = clampToRect(
      sheep.x + ((sheep.x - GATE.x) / way) * 1.35,
      sheep.z + ((sheep.z - GATE.z) / way) * 1.35,
      R.halfX - 0.5,
      R.halfZ - 0.5,
    );
    const off = distance(me, back);
    const front = me.x > sheep.x - 0.2 && off > 0.8;
    // Steht man vor dem Schaf, erst außen herum.
    const goal = front
      ? { x: back.x, z: sheep.z + (me.z >= sheep.z ? 2.6 : -2.6) }
      : off > 0.7
        ? back
        : sheep;
    const stick = stickTo(me, goal, profile, rng, 0.1);
    const far = distance(me, sheep) > R.scared.radius + 0.6 && me.x < R.gateX - 2.8;
    const rash = rng.next() < (1 - profile.judgement) * 0.75;
    const pace = far || rash ? 1 : 0.74;
    return { stick: { x: stick.x * pace, y: stick.y * pace } };
  }

  private lure(me: Shepherd, sheep: Sheep): BotAction {
    const { profile, rng } = this;
    const near = distance(me, sheep) < R.curious.sight * 0.7;
    const stick = stickTo(me, near ? { x: R.gateX - 0.4, z: 0.4 } : sheep, profile, rng, 0.2);
    // Nicht davonlaufen, das Schaf ist langsamer.
    const pace = near ? (distance(me, sheep) > 1.8 ? 0.2 : 0.45) : 0.74;
    return { stick: { x: stick.x * pace, y: stick.y * pace } };
  }

  private worth(game: FlockLogic, me: Shepherd, sheep: Sheep): number {
    const { profile, rng } = this;
    const taken = game.shepherds.filter((who) => who !== me && distance(who, sheep) < 2).length;
    const way = distance(me, sheep) + distance(sheep, GATE) * 1.3 + taken * 5;
    return -way + (sheep.black && taken === 0 ? 4 : 0) + rng.next() * 9 * (1 - profile.judgement);
  }
}

export const FLOCK_BOT_ADAPTER = kitBotAdapter(FlockLogic, FlockBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
  },
});

const full = (action: BotAction | null): BotAction | null => {
  const { x = 0, y = 0 } = action?.stick ?? {};
  const length = Math.hypot(x, y);
  return length > 0.05 ? { stick: { x: x / length, y: y / length } } : action;
};

export const FLOCK_INTRUDERS = [
  kitIntruder<FlockLogic>('renner', 'Rennt immer', (game, _slot, normal) => full(normal.act(game))),
  /** Lauert am Tor und nimmt die Schafe der anderen auf den letzten Metern. */
  kitIntruder<FlockLogic>('abstauber', 'Lauert am Tor', (game, slot, normal) => {
    const me = game.shepherd(slot);
    const near = game.sheep.some((sheep) => sheep.x > 2.5);
    if (!me || near) return normal.act(game);
    const [dx, dz] = [3 - me.x, 2 - me.z];
    const gap = Math.hypot(dx, dz) || 1;
    return { stick: gap < 0.3 ? { x: 0, y: 0 } : { x: (dx / gap) * 0.7, y: (dz / gap) * 0.7 } };
  }),
];
