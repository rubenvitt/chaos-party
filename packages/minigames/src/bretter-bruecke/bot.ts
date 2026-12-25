/**
 * Bot der Bretter-Brücke: Beide suchen sich dasselbe Brett aus, packen je ein Ende und laufen zum
 * Steg. Wer eine Weile allein hält, schleift los.
 */
import {
  distance,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  rodPoint,
  stickTo,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { PLANK_RULES as R, PlankLogic, type Plank, type Porter } from './logic.ts';

export class PlankBot extends KitBot<PlankLogic> {
  private target: number | null = null;
  private rethinkAt = 0;

  act(game: PlankLogic): BotAction | null {
    if (!this.looks()) return null;
    const { profile, rng } = this;
    const me = game.porter(this.slot);
    if (!me) return null;
    const mine = game.held(this.slot);
    if (mine) return this.haul(game, me, mine);
    const now = game.clock.time;
    const known = game.planks.find(({ id }) => id === this.target);
    if (!known || now >= this.rethinkAt || !free(known, game, me)) {
      this.target = this.choose(game, me)?.id ?? null;
      this.rethinkAt = now + 1.4;
      this.decisions++;
    }
    const plank = game.planks.find(({ id }) => id === this.target);
    if (!plank) return { stick: { x: 0, y: 0 } };
    const end = this.myEnd(plank, me, game);
    const at = plank.rod[end];
    if (distance(at, me) < R.reach * 0.75) return { stick: { x: 0, y: 0 }, hold: ['a'] };
    return { stick: stickTo(me, at, profile, rng), release: ['a'] };
  }

  private haul(game: PlankLogic, me: Porter, plank: Plank): BotAction {
    const { profile, rng } = this;
    const other = plank.hands.a === me.slot ? plank.hands.b : plank.hands.a;
    const mate = game.partner(me.slot);
    const rival = other !== null && game.sideOf(other) !== me.side;
    if (rival && rng.next() < 0.04) return { release: ['a'] };
    const waits = other === null && mate !== null && game.awake(mate) && !game.held(mate);
    if (waits && rng.next() < 0.75) return { stick: { x: 0, y: 0 } };
    const jetty = game.jetty(me.side);
    const middle = rodPoint(plank.rod, 0.5);
    // Beide laufen in dieselbe Richtung: von der Mitte des Bretts zum Steg.
    return { stick: stickTo(middle, jetty, profile, rng) };
  }

  /** Am ehesten das Brett, das jemand aus der eigenen Seite schon hält. */
  private choose(game: PlankLogic, me: Porter): Plank | undefined {
    const mate = game.partner(me.slot);
    const theirs = mate === null ? undefined : game.held(mate);
    if (theirs && free(theirs, game, me)) return theirs;
    const both = game.hands(me.side).length > 1;
    const from = game.jetty(me.side);
    const worth = (plank: Plank) => {
      const way =
        distance(rodPoint(plank.rod, 0.5), from) + distance(rodPoint(plank.rod, 0.5), me) * 0.3;
      const kind = R.kinds[plank.kind];
      return (kind.points + kind.units) / (1.5 + way / (R.carry * kind.slow * (both ? 1 : 0.6)));
    };
    const open = game.planks.filter((plank) => free(plank, game, me));
    const best = [...open].sort((a, b) => worth(b) - worth(a) || a.id - b.id);
    const at = this.rng.next() < this.profile.judgement ? 0 : this.rng.next() * best.length;
    return best[Math.floor(at)];
  }

  private myEnd(plank: Plank, me: Porter, game: PlankLogic): 'a' | 'b' {
    if (plank.hands.a !== null) return 'b';
    if (plank.hands.b !== null) return 'a';
    const mate = game.partner(me.slot);
    const them = mate === null ? undefined : game.porter(mate);
    const near = distance(plank.rod.a, me) < distance(plank.rod.b, me);
    if (!them) return near ? 'a' : 'b';
    const straight = distance(plank.rod.a, me) + distance(plank.rod.b, them);
    const crossed = distance(plank.rod.b, me) + distance(plank.rod.a, them);
    return straight < crossed || (straight === crossed && me.slot < them.slot) ? 'a' : 'b';
  }
}

/** Frei für uns: noch ein Ende offen und niemand von drüben dran. */
function free(plank: Plank, game: PlankLogic, me: Porter): boolean {
  const holders = [plank.hands.a, plank.hands.b].filter((slot) => slot !== null);
  return holders.length < 2 && holders.every((slot) => game.sideOf(slot) === me.side);
}

/** Bretter-Brücke für die Fairness-Prüfung (`pairHarness`). */
export const PLANK_BOT_ADAPTER = kitBotAdapter(PlankLogic, PlankBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('a') || action.hold?.includes('a')) game.press(slot);
    if (action.release?.includes('a')) game.release(slot);
  },
});

/** Wartet nie auf die andere Person und zieht sofort los. */
export const PLANK_INTRUDERS = [
  kitIntruder<PlankLogic>('allein', 'Wartet nie', (game, slot, normal) => {
    const me = game.porter(slot);
    const plank = game.held(slot);
    const action = normal.act(game);
    if (!me || !plank) return action;
    const dx = game.jetty(me.side).x - me.x;
    return { stick: { x: Math.sign(dx), y: Math.max(-1, Math.min(1, -me.z)) } };
  }),
];
