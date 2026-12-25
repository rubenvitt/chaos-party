/**
 * Bot für Domino-Linien: hängt die goldenen Steine der Reihe nach an seinen Weg (nächster zuerst,
 * ohne scharfe Kehren) und biegt am Ende in fremde Reihen ein. Schwache Bots nehmen oft irgendein
 * Gold, lassen A kurz los und reißen damit Lücken.
 */
import {
  KitBot,
  distance,
  kitBotAdapter,
  kitIntruder,
  stickTo,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { DOMINO_RULES, DominoLogic, angleGap, type Layer, type Stone } from './logic.ts';

export class DominoBot extends KitBot<DominoLogic> {
  private round = -1;
  private readonly visited = new Set<number>();
  private target: Stone | null = null;
  private slipUntil = 0;

  act(game: DominoLogic): BotAction | null {
    const me = game.layer(this.slot);
    if (!me || !this.looks()) return null;
    if (game.phase !== 'lay') return { stick: { x: 0, y: 0 }, release: ['a'] };
    const now = game.clock.time;
    if (game.round !== this.round) {
      this.round = game.round;
      this.visited.clear();
      this.target = null;
    }
    if (this.target && distance(me, this.target) < 0.55) {
      this.visited.add(this.target.id);
      this.target = null;
    }
    if (!this.target || !game.stones.includes(this.target)) {
      this.target = this.choose(game, me);
      this.decisions++;
    }
    if (now >= this.slipUntil && this.rng.next() < this.profile.lapse * 0.25) {
      this.slipUntil = now + 0.35;
    }
    const heading = me.heading;
    const stick = this.target
      ? stickTo(me, this.target, this.profile, this.rng, 0.05)
      : { x: Math.sin(heading + 0.12), y: Math.cos(heading + 0.12) };
    return now < this.slipUntil ? { stick, release: ['a'] } : { stick, hold: ['a'] };
  }

  private choose(game: DominoLogic, me: Layer): Stone | null {
    const { gap, goldPoints } = DOMINO_RULES;
    const open = game.stones.filter(
      (stone) =>
        stone.slot !== this.slot &&
        !this.visited.has(stone.id) &&
        distance(stone, me) <= me.left * gap,
    );
    if (open.length === 0) return null;
    if (this.rng.next() > this.profile.judgement) return this.rng.pick(open);
    const value = (stone: Stone) => {
      const way = distance(stone, me);
      const gain = stone.slot === null ? goldPoints : 1.5;
      const turn =
        me.last === null
          ? 0
          : Math.abs(angleGap(Math.atan2(stone.x - me.x, stone.z - me.z), me.heading));
      return gain / (way + 1 + Math.max(0, turn - 1) * 2);
    };
    return open.reduce((best, stone) => (value(stone) > value(best) ? stone : best));
  }
}

export const DOMINO_BOT_ADAPTER = kitBotAdapter(DominoLogic, DominoBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.release?.includes('a')) game.hold(slot, false);
    if (action.hold?.includes('a') || action.press?.includes('a')) game.hold(slot, true);
  },
});

export const DOMINO_INTRUDERS = [
  // Legt immer nur einen Kreis.
  kitIntruder<DominoLogic>('kreis', 'Legt nur Kreise', (game) => {
    const angle = game.clock.time * 1.6;
    return { stick: { x: Math.cos(angle), y: Math.sin(angle) }, hold: ['a'] };
  }),
];
