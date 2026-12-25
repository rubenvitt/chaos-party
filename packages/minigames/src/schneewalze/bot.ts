/**
 * Bot für Schneewalze: rechnet für die nächsten Sekunden durch, wo sein Schlitten sein wird und was
 * ein kleiner, mittlerer oder großer Ball dort brächte. Er hält passend lange und lässt mit seinem
 * Zeitfehler los. Schwache Bots nehmen oft irgendeinen Moment.
 */
import {
  KitBot,
  gaussian,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { HANG, WALZE_RULES, WalzeLogic, type Sled } from './logic.ts';

const SIZES = [0.1, 0.4, 0.7, 1] as const;

export class WalzeBot extends KitBot<WalzeLogic> {
  /** Loslassen zu dieser Zeit, vorher so lange halten. */
  private plan: { releaseAt: number; holdFrom: number } | null = null;

  act(game: WalzeLogic): BotAction | null {
    const me = game.sled(this.slot);
    const now = game.clock.time;
    if (!me || now < me.readyAt) return null;
    this.plan ??= this.choose(game, me);
    if (me.holdFrom === null) return now >= this.plan.holdFrom ? { hold: ['a'] } : null;
    if (now < this.plan.releaseAt) return null;
    this.plan = null;
    this.decisions++;
    return { release: ['a'] };
  }

  private choose(game: WalzeLogic, me: Sled): { releaseAt: number; holdFrom: number } {
    const now = game.clock.time;
    const start = now + (this.profile.reactionMs / 1000) * 0.4;
    const { growS, reload } = WALZE_RULES;
    const options: { at: number; size: number; value: number }[] = [];
    for (const size of SIZES) {
      for (let wait = size * growS; wait < 3.4; wait += 0.12) {
        const at = start + wait;
        const cost = wait + reload[0] + (reload[1] - reload[0]) * size + 0.3;
        const { x } = game.sledAt(me.lead, at);
        options.push({ at, size, value: this.gain(game, x, size) / cost });
      }
    }
    const sharp = this.rng.next() < this.profile.judgement;
    options.sort((a, b) => b.value - a.value);
    // Ohne gutes Urteil irgendein Moment und irgendeine Größe.
    const { at, size } = (sharp ? options[0] : this.rng.pick(options)) ?? { at: start, size: 0 };
    const slip = (gaussian(this.rng) * this.profile.timingSdMs * 3.5) / 1000;
    return { releaseAt: Math.max(now + 0.05, at + slip), holdFrom: at - size * growS };
  }

  /** Felder, die ein gerade rollender Ball neu färben würde. */
  private gain(game: WalzeLogic, x: number, size: number): number {
    const { radius, reach, rows, rollSpeed, slip, stumpRadius } = WALZE_RULES;
    const ball = {
      slot: this.slot,
      x,
      z: rows / 2 - 0.5,
      radius: radius[0] + (radius[1] - radius[0]) * size,
    };
    const end = Math.max(-rows / 2, rows / 2 - reach[0] - (reach[1] - reach[0]) * size);
    let gain = 0;
    for (; ball.z > end; ball.z--) {
      const hit = game.stumps.some(
        (at) => Math.hypot(at.x - ball.x, at.z - ball.z) < stumpRadius + ball.radius * 0.6,
      );
      if (hit) return gain + ball.radius * 2;
      for (const cell of game.under(ball)) {
        const owner = game.slope.at(cell);
        gain += owner === this.slot ? 0 : owner === 0 ? 1 : 1.3;
      }
      ball.x += (game.pull(ball) * slip * size) / rollSpeed;
      if (HANG.at(ball.x, ball.z) < 0) break;
    }
    return gain;
  }
}

export const WALZE_BOT_ADAPTER = kitBotAdapter(WalzeLogic, WalzeBot, {
  apply: (game, slot, action) => {
    if (action.release?.includes('a')) game.hold(slot, false);
    if (action.press?.includes('a')) {
      game.hold(slot, true);
      game.hold(slot, false);
    }
    if (action.hold?.includes('a')) game.hold(slot, true);
  },
});

export const WALZE_INTRUDERS = [
  // Hält immer bis zum Anschlag und lässt sofort los.
  kitIntruder<WalzeLogic>('voll', 'Immer volle Bälle', (game, slot) => {
    const me = game.sled(slot);
    if (!me) return null;
    return game.charge(me) >= 1 ? { release: ['a'] } : { hold: ['a'] };
  }),
];
