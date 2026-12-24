/**
 * Bot für Der Boden ist Brei: nascht Zucker, solange der Rückweg reicht (gutes Urteil schätzt ihn
 * besser ein), sucht sich früh ein Kissen, auf dem noch Platz sein wird (wer ist
 * näher dran?), und springt das letzte Stück. Wird sein Kissen in der Flut überladen, setzt er mit
 * gutem Urteil auf ein freies über; sonst bleibt er stur stehen.
 */
import {
  KitBot,
  distance,
  isHopping,
  kitBotAdapter,
  kitIntruder,
  stickTo,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { BREI_RULES as R, BreiLogic, type Cushion, type Hopper, type Sugar } from './logic.ts';

export class BreiBot extends KitBot<BreiLogic> {
  act(game: BreiLogic): BotAction | null {
    const me = game.hopper(this.slot);
    const now = game.clock.time;
    if (!me || me.hearts <= 0 || isHopping(me, now) || !this.looks()) return null;
    const known = game.cushions.filter((cushion) => {
      this.senses.see(cushion.id, cushion.bornAt + 0.2);
      return this.senses.noticed(cushion.id, now);
    });
    if (known.length === 0 || this.rng.next() < this.profile.lapse) return null;
    const good = this.rng.next() < this.profile.judgement;
    const snack = this.snack(game, me, good);
    if (snack) return { stick: stickTo(me, snack, this.profile, this.rng, 0.1) };
    const mine = game.cushionAt(me);
    if (mine && !this.leaves(mine, good)) {
      return { stick: stickTo(me, mine, this.profile, this.rng, mine.radius * 0.35) };
    }
    const rated = known
      .filter((cushion) => cushion !== mine)
      .map((cushion) => ({ cushion, cost: this.cost(game, me, cushion, good) }))
      .sort((a, b) => a.cost - b.cost);
    const goal = rated[0]?.cushion;
    if (!goal) return { stick: { x: 0, y: 0 } };
    this.decisions++;
    const gap = distance(me, goal);
    const hurry = game.flooded || game.turnAt - now < gap / R.speed + 0.1;
    // Der Satz ist immer gleich weit: nur springen, wenn er auf dem Kissen endet.
    const lands = Math.abs(gap - R.leapM) < goal.radius * 0.8;
    const press = hurry && lands ? { press: ['a'] as const } : {};
    return { stick: stickTo(me, goal, this.profile, this.rng, 0.2), ...press };
  }

  /** Nächster Zuckerwürfel, wenn danach noch Zeit für ein Kissen bleibt. */
  private snack(game: BreiLogic, me: Hopper, good: boolean): Sugar | null {
    if (game.flooded) return null;
    const left = game.turnAt - game.clock.time - (good ? 0.35 : 0.6);
    const now = game.clock.time;
    const options = game.sugars.filter((sugar) => {
      this.senses.see(sugar.id, sugar.bornAt);
      const back = Math.min(...game.cushions.map((c) => distance(sugar, c) - c.radius));
      return this.senses.noticed(sugar.id, now) && (distance(me, sugar) + back) / R.speed < left;
    });
    return options.sort((a, b) => distance(me, a) - distance(me, b))[0] ?? null;
  }

  /** Lohnt es sich, das Kissen zu verlassen? */
  private leaves(mine: Cushion, good: boolean): boolean {
    return good && (mine.load > mine.holds || mine.sunk > 0.8);
  }

  private cost(game: BreiLogic, me: Hopper, cushion: Cushion, good: boolean): number {
    const gap = distance(me, cushion);
    if (!good) return gap;
    const ahead = game.hoppers.filter((other) => {
      return other !== me && other.hearts > 0 && distance(other, cushion) < gap;
    }).length;
    return gap + (ahead >= cushion.holds ? 5 : 0) + cushion.sunk * 2;
  }
}

/** Der Boden ist Brei für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const BREI_BOT_ADAPTER = kitBotAdapter(BreiLogic, BreiBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('a')) game.leap(slot);
  },
});

/** Störer: drängt sich immer aufs vollste Kissen. */
export const BREI_INTRUDERS = [
  kitIntruder<BreiLogic>('draengler', 'Drängler (vollstes Kissen)', (game, slot) => {
    const me = game.hopper(slot);
    const goal = [...game.cushions].sort((a, b) => b.load - a.load || a.id - b.id)[0];
    if (!me || !goal) return null;
    const gap = Math.max(0.2, distance(me, goal));
    return { stick: { x: (goal.x - me.x) / gap, y: (goal.z - me.z) / gap } };
  }),
];
