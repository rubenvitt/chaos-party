/**
 * Bot für Spinnennetz: bewertet alle Knotenpaare danach, welche angekündigten Fliegen er damit
 * rechtzeitig vor fremden Fäden erwischt, wie lang der Faden ist und was er zerschneidet, geteilt
 * durch den Weg. Schwache Bots spannen oft irgendeinen Faden.
 */
import {
  KitBot,
  distance,
  kitBotAdapter,
  kitIntruder,
  segmentsCross,
  stickOnto,
  type BotAction,
  type Point,
} from '@chaos-party/minigame-kit';
import { KNOTS, NETZ_RULES, NetzLogic, type Fly, type Spider } from './logic.ts';

export class NetzBot extends KitBot<NetzLogic> {
  private goal: { a: number; b: number } | null = null;
  private keepUntil = 0;

  act(game: NetzLogic): BotAction | null {
    const me = game.spider(this.slot);
    if (!me || !this.looks()) return null;
    const now = game.clock.time;
    for (const fly of game.flies) this.senses.see(fly.id, now);
    if (!this.goal || (now >= this.keepUntil && me.from === null)) {
      this.goal = this.choose(game, me);
      this.keepUntil = now + 1.5;
      this.decisions++;
    }
    const knot = me.from === null ? this.goal.a : this.goal.b;
    const target = KNOTS[knot];
    if (!target) return null;
    const stick = stickOnto(me, target, this.profile, this.rng, NETZ_RULES.speed);
    if (game.knotAt(me) !== knot || knot === me.from) {
      if (knot === me.from) this.goal = null;
      return { stick };
    }
    if (this.rng.next() < this.profile.lapse * 2) return { stick };
    this.decisions++;
    // Der zweite Knoten wird erst jetzt gewählt: Inzwischen fliegt vielleicht etwas anderes.
    this.goal = me.from === null ? { a: knot, b: this.choose(game, me, knot).b } : null;
    return { stick, press: ['a'] };
  }

  private choose(game: NetzLogic, me: Spider, fixed?: number): { a: number; b: number } {
    const now = game.clock.time;
    const flies = game.flies.filter((fly) => this.senses.noticed(fly.id, now));
    const starts = fixed === undefined ? KNOTS.keys() : [fixed];
    const sharp = this.rng.next() < this.profile.judgement;
    let best = { a: fixed ?? 0, b: fixed === 1 ? 2 : 1 };
    let bestValue = -Infinity;
    for (const a of starts) {
      for (const [b, q] of KNOTS.entries()) {
        const p = KNOTS[a];
        if (!p || a === b) continue;
        const way = distance(me, p) + distance(p, q);
        const ready = now + way / (NETZ_RULES.speed * 0.9) + 0.15;
        const value = sharp ? this.worth(game, flies, p, q, ready) / (way + 1.5) : this.rng.next();
        if (value > bestValue) [best, bestValue] = [{ a, b }, value];
      }
    }
    return best;
  }

  private worth(game: NetzLogic, flies: readonly Fly[], p: Point, q: Point, ready: number): number {
    // Senkrechte Ausdehnung fängt, was von der Seite kommt.
    let value = Math.abs(p.z - q.z) * 0.22;
    for (const fly of flies) {
      const at = game.flyAt(fly, ready);
      if (!segmentsCross(at, fly.to, p, q)) continue;
      const owner = game.threads.find((thread) => segmentsCross(at, fly.to, ...game.ends(thread)));
      if (owner?.slot === this.slot) continue;
      value += (fly.bumble ? NETZ_RULES.bumblePoints : 1) * 1.4;
    }
    for (const thread of game.threads) {
      const [r, s] = game.ends(thread);
      const twin = (r === p && s === q) || (r === q && s === p);
      if (thread.slot === this.slot) value -= twin ? 9 : 0;
      else if (twin || segmentsCross(p, q, r, s)) value += 0.4;
    }
    return value;
  }
}

export const NETZ_BOT_ADAPTER = kitBotAdapter(NetzLogic, NetzBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('a')) game.spin(slot);
  },
});

export const NETZ_INTRUDERS = [
  // Pendelt nur an einem Rand auf und ab.
  kitIntruder<NetzLogic>('pendler', 'Immer derselbe Faden', (game) => {
    const up = Math.floor(game.clock.time / 1.6) % 2 === 0;
    const press = Math.round(game.clock.time * 60) % 12 === 0;
    return { stick: { x: -0.7, y: up ? 0.7 : -0.7 }, ...(press ? { press: ['a'] as const } : {}) };
  }),
];
