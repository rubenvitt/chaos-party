/**
 * Bot für Schattenraten: vergleicht Umrisse und hält manchmal einen Doppelgänger für das Richtige.
 * Kommen ihm Zweifel, guckt er bei den anderen Lampen ab, und beim Platztausch verliert er sein Ding
 * gelegentlich aus den Augen.
 */
import {
  KitBot,
  kitBotAdapter,
  kitIntruder,
  steerAim,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { SchattenLogic, THINGS } from './logic.ts';

export class SchattenBot extends KitBot<SchattenLogic> {
  private round = -1;
  private thing: number | null = null;
  /** Wo er das Ding zuletzt gesehen hat. */
  private spot = { x: 0, y: 4 };
  private thinkAt = 0;
  private doubted = false;
  private lost = false;

  act(game: SchattenLogic): BotAction | null {
    const { profile, rng } = this;
    const now = game.clock.time;
    const me = game.torch(this.slot);
    if (!me || game.shelf.length === 0 || !this.looks()) return null;
    if (this.round !== game.rounds.round) {
      this.round = game.rounds.round;
      this.thing = null;
      this.doubted = false;
      this.lost = false;
      this.thinkAt = now + 0.2 + profile.reactionMs / 1000 + rng.next() * 0.6;
    }
    if (game.rounds.phase === 'loesen') return { stick: { x: 0, y: 0 } };
    if (now >= this.thinkAt) this.think(game, now);
    if (this.thing === null) return { stick: { x: 0, y: 0 } };
    if (game.swap && !this.lost && rng.next() < 0.004 / profile.judgement) this.lost = true;
    if (!this.lost) this.spot = game.placeOf(this.thing);
    return { stick: steerAim(me, this.spot, profile, rng) };
  }

  private think(game: SchattenLogic, now: number): void {
    const { profile, rng } = this;
    this.decisions++;
    const sure = 0.46 + profile.judgement * 0.34 - game.warp * 0.25;
    if (this.thing === null) {
      const twin = THINGS[game.right]?.twin;
      const twins = game.shelf.filter((thing) => THINGS[thing]?.twin === twin);
      const pool = rng.next() < 0.75 ? twins : game.shelf;
      this.thing = rng.next() < sure ? game.right : rng.pick(pool);
      this.thinkAt = now + 0.9 + rng.next() * 0.6;
      return;
    }
    this.thinkAt = Infinity;
    if (this.doubted) return;
    this.doubted = true;
    // Leuchten zwei andere woanders auf dasselbe Ding, lässt er sich davon überzeugen.
    const seen = game.torches.filter(({ slot }) => slot !== this.slot).map((t) => game.litBy(t));
    const crowd = seen.find((thing, n) => thing !== null && seen.indexOf(thing) !== n);
    if (crowd !== undefined && crowd !== null && rng.next() < 0.6) this.thing = crowd;
    else if (rng.next() < sure * 0.4) this.thing = game.right;
    this.lost = false;
  }
}

/** Schattenraten für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const SCHATTEN_BOT_ADAPTER = kitBotAdapter(SchattenLogic, SchattenBot, {
  apply: (game, slot, { stick }) => {
    if (stick) game.setStick(slot, stick.x, stick.y);
  },
});

export const SCHATTEN_INTRUDERS = [
  kitIntruder<SchattenLogic>(
    'abgucker',
    'Leuchtet immer der führenden Lampe nach',
    (game, slot) => {
      const me = game.torch(slot);
      const others = game.torches.filter((torch) => torch.slot !== slot);
      others.sort((a, b) => game.board.get(b.slot) - game.board.get(a.slot));
      const [to] = others;
      if (!me || !to) return null;
      const gap = Math.max(0.4, Math.hypot(to.x - me.x, to.y - me.y));
      return { stick: { x: (to.x - me.x) / gap, y: (to.y - me.y) / gap } };
    },
  ),
];
