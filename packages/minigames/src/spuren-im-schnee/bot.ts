/**
 * Bot für Spuren im Schnee: schaut sich an der Hütte die Reihen an, solange sie frei sind, und
 * hüpft dann los. Je mehr Reihen er sich merken muss, desto eher tritt er daneben; Löcher, in denen
 * er schon steckte, meidet er.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  recallChance,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { SPUREN_RULES as R, SpurenLogic, type Hiker, type Tread } from './logic.ts';

const STILL = { x: 0, y: 0 };
const point = (tread: Tread) => ({ x: tread * 0.8, y: tread === 0 ? 1 : 0.6 });

export class SpurenBot extends KitBot<SpurenLogic> {
  private part = -1;
  private known = new Map<number, Tread>();
  private nextAt = 0;
  private pushed = false;

  act(game: SpurenLogic): BotAction | null {
    const me = game.hiker(this.slot);
    const now = game.clock.time;
    if (!me) return null;
    // Nach jedem Hüpfer lässt er den Stick los.
    if (this.pushed) {
      this.pushed = false;
      return { stick: STILL };
    }
    if (game.isStuck(me)) {
      this.nextAt = Math.max(this.nextAt, me.stuckUntil + this.pause() * 0.5);
      return null;
    }
    const { from, to } = SpurenLogic.partOf(me.distance);
    if (this.part !== from) {
      // Die nächsten Spuren zeigen sich erst beim Landen.
      if (now < me.hopUntil + 0.05) return null;
      this.part = from;
      // An der Hütte bleibt er erst einmal stehen und liest.
      this.known.clear();
      this.nextAt = now + this.learn(me, from, to, now);
      return null;
    }
    if (now < this.nextAt || me.queued !== null || now < me.sledUntil) return null;
    this.nextAt = now + this.pause();
    this.pushed = true;
    this.decisions++;
    return { stick: point(this.choose(game, me)) };
  }

  private pause(): number {
    const { reactionMs, timingSdMs } = this.profile;
    return Math.max(0.05, (200 + reactionMs * 0.6 + gaussian(this.rng) * timingSdMs) / 1000);
  }

  /**
   * Liest eine Reihe nach der anderen, bis der Schnee schneller ist, und merkt sich, was er kann.
   * Liefert, wie lange er dafür dasteht (s).
   */
  private learn(me: Hiker, from: number, to: number, now: number): number {
    const { profile, rng } = this;
    const readS = 0.22 + profile.reactionMs / 8000;
    // Mal ist man wacher, mal nicht.
    const chance = recallChance(profile, to - from - 2.5) + gaussian(rng) * 0.22;
    let spent = profile.reactionMs / 1000;
    for (let row = from; row < to; row++) {
      if (now + spent + readS > me.coverAt + (row - from) * R.coverRowS) break;
      spent += readS;
      const tread = me.path[row];
      if (tread !== undefined && rng.next() < chance) this.known.set(row, tread);
    }
    return spent;
  }

  private choose(game: SpurenLogic, me: Hiker): Tread {
    const row = me.distance;
    const visible = game.cover(me, row) < 0.4 ? me.path[row] : undefined;
    const known = visible ?? this.known.get(row);
    if (known !== undefined && !me.holes.has(known)) return known;
    return this.rng.pick(([-1, 0, 1] as const).filter((tread) => !me.holes.has(tread)));
  }
}

/** Spuren im Schnee für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const SPUREN_BOT_ADAPTER = kitBotAdapter(SpurenLogic, SpurenBot, {
  apply: (game, slot, { stick }) => {
    if (stick) game.setStick(slot, stick.x, stick.y);
  },
});

export const SPUREN_INTRUDERS = [
  kitIntruder<SpurenLogic>('raten', 'Schaut nicht hin und rät jeden Tritt', (game, slot) => {
    const me = game.hiker(slot);
    if (me?.held !== null) return { stick: STILL };
    const free = ([0, -1, 1] as const).filter((tread) => !me.holes.has(tread));
    return { stick: point(free[0] ?? 0) };
  }),
];
