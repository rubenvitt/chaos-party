/**
 * Bot des Ameisen-Picknicks: läuft zur gefährlichsten Ameise und pustet, hebt Essen auf und trägt es
 * zurück. Ist der Weg weit, wird auch mal genascht; wer schlecht einschätzt, nascht öfter.
 */
import {
  bestOf,
  distance,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  stickTo,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { PICNIC_RULES as R, PicnicLogic, type Ant, type Guest } from './logic.ts';

export class PicnicBot extends KitBot<PicnicLogic> {
  private target = -1;

  act(game: PicnicLogic): BotAction | null {
    const now = game.clock.time;
    for (const ant of game.ants) this.senses.see(ant.id, now);
    this.settle(0.5);
    if (!this.looks()) return null;
    const { profile, rng } = this;
    const me = game.guest(this.slot);
    if (!me) return null;
    const near = game.ants.filter(
      (ant) => now >= ant.fleeUntil && this.senses.noticed(ant.id, now),
    );
    if (me.food) {
      const far = distance(me, { x: 0, z: 0 }) > 4.6;
      const greedy = far && rng.next() < 0.03 + (1 - profile.judgement) * 0.08;
      const home = { x: clamp(me.x, R.rugX - 0.4), z: clamp(me.z, R.rugZ - 0.4) };
      const stick = stickTo(me, home, profile, rng);
      return greedy ? { stick, press: ['b'] } : { stick };
    }
    const lost = bestOf(
      game.foods.filter(({ at }) => at === 'gras'),
      (food) => -distance(food, me),
    );
    let prey = near.find(({ id }) => id === this.target);
    if (!prey) {
      prey = bestOf(near, (ant) => this.worth(game, me, ant));
      this.target = prey?.id ?? -1;
      if (prey) this.decisions++;
    }
    if (lost && (!prey || distance(lost, me) < distance(prey, me) + 1))
      return { stick: stickTo(me, lost, profile, rng) };
    if (!prey) return { stick: stickTo(me, { x: me.x * 0.7, z: me.z * 0.7 }, profile, rng, 1) };
    const stick = stickTo(me, prey, profile, rng);
    const aim = Math.atan2(prey.x - me.x, prey.z - me.z) - me.heading;
    const ready = distance(prey, me) < R.puffR * 0.85 && Math.cos(aim) > 0.72;
    return ready && rng.next() > profile.lapse * 2 ? { stick, press: ['a'] } : { stick };
  }

  private worth(game: PicnicLogic, me: Guest, ant: Ant): number {
    const { profile, rng } = this;
    const helpers = game.guests.filter((who) => who !== me && distance(who, ant) < 2).length;
    const base = (ant.food ? 5 : 2) - distance(ant, me) - helpers * 2.5;
    return base + (rng.next() - 0.5) * 8 * (1 - profile.judgement);
  }
}

const clamp = (value: number, half: number) => Math.max(-half, Math.min(half, value));

export const PICNIC_BOT_ADAPTER = kitBotAdapter(PicnicLogic, PicnicBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('a')) game.puff(slot);
    if (action.press?.includes('b')) game.snack(slot);
  },
});

/** Isst alles auf, was in die Hände kommt. */
export const PICNIC_INTRUDERS = [
  kitIntruder<PicnicLogic>('nascher', 'Nascht alles', (game, slot, normal) => {
    const action = normal.act(game);
    return game.guest(slot)?.food ? { ...action, press: ['b'] } : action;
  }),
];
