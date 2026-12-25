/**
 * Bot für Katz und Mäuse: Die Katze läuft der langsamsten Maus in Reichweite nach und springt, wenn
 * es passt. Mäuse sammeln bis zu ihrer Wunschlast, weichen der Katze aus und befreien Freunde.
 */
import {
  distance,
  headingOf,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  noisyStick,
  stickTo,
  type BotAction,
  type Point,
} from '@chaos-party/minigame-kit';
import { CAT_RULES as R, CatLogic, type Runner } from './logic.ts';

const nearest = <T extends Point>(items: readonly T[], at: Point): T | undefined =>
  [...items].sort((a, b) => distance(a, at) - distance(b, at))[0];

export class CatBot extends KitBot<CatLogic> {
  private wish = 2;

  act(game: CatLogic): BotAction | null {
    const me = game.runner(this.slot);
    if (me === game.cat) this.settle(0.35);
    if (!me || game.isTrapped(me) || !this.looks()) return null;
    return me === game.cat ? this.hunt(game, me) : this.sneak(game, me);
  }

  private hunt(game: CatLogic, me: Runner): BotAction {
    const { profile, rng } = this;
    const now = game.clock.time;
    const prey = game.mice
      .filter((mouse) => !game.isTrapped(mouse) && !game.isHome(mouse) && now >= mouse.safeUntil)
      .map((mouse) => {
        const greed = mouse.cheese * 0.9 * profile.judgement;
        return { mouse, cost: distance(me, mouse) - greed };
      })
      .sort((a, b) => a.cost - b.cost)[0]?.mouse;
    if (!prey) {
      // Alle weg: beim Knäuel lauern, sonst in der Mitte.
      const bait = game.mice.find((mouse) => game.isTrapped(mouse));
      return { stick: stickTo(me, bait ?? { x: 0, z: 0 }, profile, rng, 1.6) };
    }
    const lead = 0.28 * profile.awareness;
    const speed = game.speedOf(prey);
    const aim = { x: prey.x + prey.stickX * speed * lead, z: prey.z + prey.stickY * speed * lead };
    const stick = stickTo(me, aim, profile, rng, 0);
    const close = distance(me, prey) < 2.3;
    const jumps = close && now >= me.dashReadyAt && rng.next() > profile.lapse * 3;
    return jumps ? { stick, press: ['a'] } : { stick };
  }

  private sneak(game: CatLogic, me: Runner): BotAction {
    const { profile, rng } = this;
    const now = game.clock.time;
    const { cat } = game;
    const gap = distance(cat, me);
    const goal = this.goal(game, me);
    const alarmed = gap < 1.7 + profile.awareness * 1.3 && now >= me.safeUntil;
    if (!alarmed) return { stick: stickTo(me, goal, profile, rng, 0.05) };
    // Von der Katze weg, ein Stück zum Ziel und nie in die Ecke.
    const away = { x: (me.x - cat.x) / gap, z: (me.z - cat.z) / gap };
    const wall = { x: -me.x / R.halfX, z: -me.z / R.halfZ };
    const far = Math.max(0.1, distance(goal, me));
    const pull = distance(goal, cat) > gap ? 0.9 : 0.2;
    const x = away.x + Math.abs(wall.x) ** 5 * wall.x + ((goal.x - me.x) / far) * pull;
    const z = away.z + Math.abs(wall.z) ** 5 * wall.z + ((goal.z - me.z) / far) * pull;
    const stick = noisyStick(Math.atan2(z, x), profile, rng);
    const bolts = gap < 2.1 && now >= me.dashReadyAt && rng.next() < profile.awareness;
    return bolts ? { stick, press: ['a'] } : { stick };
  }

  private goal(game: CatLogic, me: Runner): Point {
    const { profile } = this;
    const home = nearest(R.holes, me) ?? R.holes[0];
    if (me.cheese >= this.wish || (me.cheese > 0 && game.clock.remainingS < 5)) return home;
    if (me.cheese === 0 && this.wish !== 2 && game.isHome(me)) this.wish = 2;
    const stuck = nearest(
      game.mice.filter((mouse) => game.isTrapped(mouse)),
      me,
    );
    if (stuck && distance(game.cat, stuck) > 2.2 && profile.judgement > 0.5) return stuck;
    const ready = game.cheeses.filter((cheese) => game.clock.time >= cheese.readyAt - 0.4);
    const safe = ready.filter((cheese) => distance(cheese, game.cat) > 2.4);
    return nearest(safe.length > 0 ? safe : ready, me) ?? home;
  }
}

/** Katz und Mäuse für die Fairness-Prüfung (`soloHarness`). */
export const CAT_BOT_ADAPTER = kitBotAdapter(CatLogic, CatBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('a')) game.dash(slot);
  },
});

/** Katze bewacht nur ein Loch; Maus trägt jedes Stück einzeln heim. */
export const CAT_INTRUDERS = [
  kitIntruder<CatLogic>(
    'stur',
    'Bewacht ein Loch / bringt jedes Stück einzeln',
    (game, slot, bot) => {
      const me = game.runner(slot);
      if (!me) return null;
      const to = (at: Point) => {
        const angle = headingOf(at.x - me.x, at.z - me.z);
        return { stick: { x: Math.sin(angle), y: Math.cos(angle) } };
      };
      if (me === game.cat) return to({ x: R.holes[0].x + 1.3, z: R.holes[0].z - 1.3 });
      return me.cheese > 0 ? to(nearest(R.holes, me) ?? me) : bot.act(game);
    },
  ),
];
