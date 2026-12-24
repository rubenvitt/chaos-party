/**
 * Bot für Wasserbomben-Füllen: füllt, schaut, wann die nächste Ente vor ihm ist, und wirft so, dass
 * der Ballon mit ihr zusammen ankommt. Zittert der Ballon, wirft er lieber gleich.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { arcGap, BOMBEN_RULES as R, BombenLogic, type Filler } from './logic.ts';

/** Trifft ein Wurf von `me` in `inS` Sekunden, der dann `size` groß ist? Zahl der Enten. */
function hits(game: BombenLogic, me: Filler, inS: number, size: number): number {
  const at = inS + R.flightS;
  const later = game.clock.time + at;
  return game.ducks.filter(({ angle, diveUntil }) => {
    const there = angle + game.swim * at;
    return later >= diveUntil && arcGap(there, me.angle) < game.reach(size) * 0.85;
  }).length;
}

export class BombenBot extends KitBot<BombenLogic> {
  private holding = false;
  private throwAt = Infinity;
  private nerve = 0.85;
  private nextAt = 0.2;

  act(game: BombenLogic): BotAction | null {
    const { profile, rng } = this;
    const me = game.filler(this.slot);
    const now = game.clock.time;
    if (!me || now < me.wetUntil) {
      this.holding = false;
      return null;
    }
    if (!this.holding) {
      if (now < this.nextAt) return null;
      this.holding = true;
      this.throwAt = Infinity;
      // Wie groß wird der Ballon höchstens? Schwache Nerven werfen früh, Leichtsinn zu spät.
      this.nerve = 0.88 + gaussian(rng) * (0.03 + (1 - profile.judgement) * 0.2);
      this.decisions++;
      return { hold: ['a'] };
    }
    const size = game.size(me);
    if (this.throwAt === Infinity && size > 0.4 && this.looks()) {
      const left = Math.max(0, (this.nerve - size) * R.fillS);
      const waits = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6].filter((wait) => wait <= left + 0.05);
      // Der späteste Moment, in dem noch eine Ente vorbeikommt, gibt den größten Ballon.
      const good = waits.filter((wait) => hits(game, me, wait, size + wait / R.fillS) > 0);
      const wait = good.at(rng.next() < profile.judgement ? -1 : 0);
      const slip = (gaussian(rng) * profile.timingSdMs) / 1000;
      if (wait !== undefined) this.throwAt = now + Math.max(0, wait + slip);
      else if (left <= 0) this.throwAt = now + profile.reactionMs / 3000;
    }
    if (now < this.throwAt) return null;
    this.holding = false;
    this.nextAt = now + profile.reactionMs / 2500;
    return { release: ['a'] };
  }
}

/** Wasserbomben-Füllen für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const BOMBEN_BOT_ADAPTER = kitBotAdapter(BombenLogic, BombenBot, {
  apply: (game, slot, action) => {
    if (action.press?.includes('a') || action.hold?.includes('a')) game.fill(slot);
    if (action.press?.includes('a') || action.release?.includes('a')) game.release(slot);
  },
});

/** Wirft immer mit derselben Füllung, ohne auf die Enten zu schauen. */
const fixed = (id: string, label: string, size: number) =>
  kitIntruder<BombenLogic>(id, label, (game, slot) => {
    const me = game.filler(slot);
    if (!me) return null;
    if (me.since === null) return { hold: ['a'] };
    return game.size(me) >= size ? { release: ['a'] } : null;
  });
export const BOMBEN_INTRUDERS = [
  fixed('klein', 'Wirft lauter kleine Ballons', 0.2),
  fixed('gross', 'Wirft blind mit 90 %', 0.9),
];
