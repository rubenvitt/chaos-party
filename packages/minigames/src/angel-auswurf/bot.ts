/**
 * Bot für Angel-Auswurf: sucht einen Fisch, der gleich vor ihm vorbeikommt, lädt genau die Tiefe
 * und kurbelt im Drill mit Gegenhalten. Schwächere merken einen Richtungswechsel spät.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { ANGEL_RULES as R, AngelLogic, type Angler } from './logic.ts';

export class AngelBot extends KitBot<AngelLogic> {
  private power = 0;
  private pressAt = 0;
  private giveUpAt = 0;
  private tapAt = 0;
  private side: 1 | -1 = 1;
  private seenDir: 1 | -1 = 1;
  private seenAt = 0;
  private phase = 'bereit';

  act(game: AngelLogic): BotAction | null {
    const me = game.angler(this.slot);
    if (!me) return null;
    const { profile, rng } = this;
    const now = game.clock.time;
    if (this.phase !== me.phase) {
      this.phase = me.phase;
      this.pressAt = now + (profile.reactionMs / 1000) * 0.8;
      this.tapAt = this.pressAt;
      this.seenDir = me.dir;
      this.seenAt = this.pressAt;
      this.giveUpAt = now + 2.2 + rng.next() * 2;
      if (me.phase === 'bereit') this.power = 0;
    }
    if (me.phase === 'laden') {
      return me.power >= this.power ? { release: ['a'] } : null;
    }
    if (me.phase === 'drill') return this.fight(me, now);
    if (now < this.pressAt) return null;
    if (me.phase === 'warten' && now > this.giveUpAt) return { press: ['a'], release: ['a'] };
    if (me.phase !== 'bereit' || !this.looks()) return null;
    const depth = this.choose(game, me);
    if (depth === null) return null;
    const share = (depth - R.nearZ) / (R.farZ - R.nearZ);
    this.power = Math.max(0.03, Math.min(0.97, share + gaussian(rng) * profile.aimNoise * 0.22));
    this.decisions++;
    return { hold: ['a'], stick: { x: 0, y: 0 } };
  }

  private fight(me: Angler, now: number): BotAction {
    const { profile, rng } = this;
    if (me.dir !== this.seenDir) {
      this.seenDir = me.dir;
      this.seenAt = now + profile.reactionMs / 1000;
    }
    if (now >= this.seenAt) this.side = me.dir === 1 ? -1 : 1;
    const stick = { x: this.side, y: 0 };
    if (now < this.tapAt) return { stick };
    this.tapAt = now + R.fullTapS * (1.05 + rng.next() * 0.3) + profile.lapse * 0.3;
    return { stick, press: ['a'], release: ['a'] };
  }

  /** Tiefe des lohnendsten Fischs, der nach dem Wurf vor dem Bot vorbeikommt. */
  private choose(game: AngelLogic, me: Angler): number | null {
    const { profile, rng } = this;
    const rated = game.fish
      .map(({ dir, kind, x, z }) => {
        const { kg, speed } = R.kinds[kind] ?? { kg: 1, speed: 1 };
        const arrives = ((me.x - x) * dir + R.biteR * 0.5) / speed;
        const ready = ((z - R.nearZ) / (R.farZ - R.nearZ)) * R.chargeS + R.castS;
        return { z, wait: arrives - ready, kg };
      })
      .filter(({ wait }) => wait > 0.1 && wait < 3.5)
      .sort((a, b) => b.kg / (b.wait + 3) - a.kg / (a.wait + 3));
    if (rated.length === 0) return null;
    return (rng.next() < profile.judgement ? rated[0] : rng.pick(rated))?.z ?? null;
  }
}

/** Angel-Auswurf für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const ANGEL_BOT_ADAPTER = kitBotAdapter(AngelLogic, AngelBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x);
    if (action.press?.includes('a') || action.hold?.includes('a')) game.press(slot);
    if (action.release?.includes('a')) game.release(slot);
  },
});

/** Wirft immer gleich weit; im Drill wie der normale Bot. */
const alwaysCasts = (id: string, label: string, power: number) =>
  kitIntruder<AngelLogic>(id, label, (game, slot, normal) => {
    const me = game.angler(slot);
    const action = normal.act(game);
    if (me?.phase === 'bereit') return { hold: ['a'] };
    if (me?.phase === 'laden') return me.power >= power ? { release: ['a'] } : null;
    return me?.phase === 'warten' ? null : action;
  });
export const ANGEL_INTRUDERS = [
  alwaysCasts('kurz', 'Wirft immer kurz', 0.1),
  alwaysCasts('weit', 'Wirft immer weit', 0.85),
];
