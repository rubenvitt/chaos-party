/**
 * Bot für Schneeengel: sucht die Stelle mit dem glattesten Schnee in der Nähe, läuft darauf zu und
 * lässt sich fallen, sobald unter ihm genug glatt ist. Je besser das Urteil, desto höher sein
 * Anspruch; schwache Bots werfen sich oft in halb zertrampelten Schnee.
 */
import {
  KitBot,
  kitBotAdapter,
  kitIntruder,
  stickTo,
  type BotAction,
  type Point,
} from '@chaos-party/minigame-kit';
import { ENGEL_RULES, EngelLogic, SNOW, type Stomper } from './logic.ts';

const SPOTS: readonly Point[] = SNOW.where(
  ({ x, z }) => Math.abs(x) <= ENGEL_RULES.cols / 2 - 1 && Math.abs(z) <= ENGEL_RULES.rows / 2 - 1,
).map((cell) => SNOW.center(cell));

export class EngelBot extends KitBot<EngelLogic> {
  private target: Point | null = null;
  private keepUntil = 0;

  act(game: EngelLogic): BotAction | null {
    const me = game.stomper(this.slot);
    const now = game.clock.time;
    if (!me || now < me.layUntil || !this.looks()) return null;
    if (!this.target || now >= this.keepUntil) {
      this.target = this.choose(game, me);
      this.keepUntil = now + 1.2;
      this.decisions++;
    }
    const stick = stickTo(me, this.target, this.profile, this.rng, 0.3);
    const worth = game.worth(game.landing(me));
    // Wer schon lange sucht, gibt sich mit weniger zufrieden.
    const wanted = this.rng.next() < this.profile.judgement ? 5 : 2;
    const rash = this.rng.next() < this.profile.falseStart * 0.35;
    if (worth < wanted && !rash) return { stick };
    this.target = null;
    this.decisions++;
    return { stick, press: ['a'] };
  }

  private choose(game: EngelLogic, me: Stomper): Point {
    let best: Point = SPOTS[0] ?? me;
    let bestValue = -Infinity;
    for (const spot of SPOTS) {
      const d = Math.hypot(spot.x - me.x, spot.z - me.z);
      if (d < 1) continue;
      const crowd = game.stompers.some(
        (other) => other !== me && Math.hypot(other.x - spot.x, other.z - spot.z) < d,
      );
      const guess = (1 - this.profile.judgement) * 5 * this.rng.next();
      const value = (game.worth(spot) + guess) / (1.5 + d) - (crowd ? 0.15 : 0);
      if (value > bestValue) [best, bestValue] = [spot, value];
    }
    return best;
  }
}

export const ENGEL_BOT_ADAPTER = kitBotAdapter(EngelLogic, EngelBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('a')) game.lay(slot);
  },
});

export const ENGEL_INTRUDERS = [
  // Läuft geradeaus hin und her und wirft sich nach der Uhr.
  kitIntruder<EngelLogic>('uhr', 'Fallen nach der Uhr', (game, slot) => {
    const beat = Math.floor(game.clock.time / 2 + slot);
    const angle = beat * 2.4;
    return {
      stick: { x: Math.cos(angle), y: Math.sin(angle) },
      ...(Math.round(game.clock.time * 60) % 120 === 0 ? { press: ['a'] as const } : {}),
    };
  }),
];
