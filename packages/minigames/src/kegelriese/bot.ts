/**
 * Bot für den Kegelriesen: Der Riese zielt auf den Kegel mit den meisten Nachbarn, holt Schwung und
 * lenkt die Kugel nach. Kegel holen Kronen, halten Abstand und treten oder hüpfen zur Seite.
 */
import {
  distance,
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  stickOnto,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { PIN_RULES as R, PinLogic, type Pin } from './logic.ts';

export class PinBot extends KitBot<PinLogic> {
  private target: Pin | null = null;
  private slip = 0;
  private wish = 0.6;
  private side: 1 | -1 = 1;
  private sideFor = -1;

  act(game: PinLogic): BotAction | null {
    const pin = game.pin(this.slot);
    if (pin) this.settle(0.6, 0.2);
    if (pin && game.ball) this.senses.see(game.ball.id, game.clock.time);
    if (!this.looks()) return null;
    return pin ? this.dodge(game, pin) : this.bowl(game);
  }

  private bowl(game: PinLogic): BotAction {
    const { profile, rng } = this;
    const { ball, giant } = game;
    const up = game.pins.filter((pin) => !game.isDown(pin));
    if (ball) {
      // Nachlenken auf den nächsten vor der Kugel; Hin und Her kostet Genauigkeit.
      const next = up
        .filter((pin) => pin.z > ball.z)
        .sort((a, b) => Math.abs(a.x - ball.x) - Math.abs(b.x - ball.x))[0];
      if (!next) return { stick: { x: 0, y: 0 } };
      const inS = Math.max(0.12, (next.z - ball.z) / ball.vz);
      const miss = next.x + this.slip - (ball.x + ball.vx * inS);
      const x = Math.max(-1, Math.min(1, (2 * miss) / (R.spin * inS * inS)));
      return { stick: { x: x * (0.25 + profile.judgement * 0.75), y: 0 } };
    }
    if (!this.target || game.isDown(this.target)) {
      const crowd = (pin: Pin) =>
        up.filter((other) => distance(pin, other) < R.topple + 0.4).length;
      const best = [...up].sort((a, b) => crowd(b) - crowd(a))[0];
      const pick = rng.next() < profile.judgement ? best : up.length > 0 ? rng.pick(up) : undefined;
      this.target = pick ?? null;
      this.slip = gaussian(rng) * profile.aimNoise * 4;
      this.wish = 0.35 + rng.next() * 0.65;
    }
    const goal = this.target ? this.target.x + this.slip * 0.5 : 0;
    const off = goal - giant.x;
    const stick = { x: Math.abs(off) < 0.12 ? 0 : Math.max(-1, Math.min(1, off * 1.4)), y: 0 };
    if (game.windingSince === null) {
      const ready = this.target !== null && Math.abs(off) < 0.9 && game.clock.time >= game.readyAt;
      return ready ? { stick, hold: ['a'] } : { stick };
    }
    if (game.power < this.wish) return { stick };
    this.target = null;
    return { stick: { x: 0, y: 0 }, release: ['a'] };
  }

  private dodge(game: PinLogic, me: Pin): BotAction | null {
    const { profile, rng } = this;
    const now = game.clock.time;
    const { ball } = game;
    if (game.isDown(me)) return null;
    if (ball && ball.z < me.z && this.senses.noticed(ball.id, now)) {
      const inS = (me.z - ball.z) / ball.vz;
      const off = me.x - (ball.x + ball.vx * inS);
      if (Math.abs(off) < 1.5 && now >= me.safeUntil) {
        if (this.sideFor !== ball.id) {
          this.sideFor = ball.id;
          const open = R.halfX - 0.5 - Math.abs(me.x + Math.sign(off || 1) * 1.2);
          this.side = (open > 0 ? Math.sign(off || 1) : -Math.sign(off || 1)) as 1 | -1;
        }
        const jumps = inS < 0.3 && now >= me.hopReadyAt && rng.next() < profile.awareness * 0.4;
        const stick = { x: this.side, y: 0 };
        return jumps ? { stick, press: ['a'] } : { stick };
      }
    }
    const crown = game.crowns
      .filter((entry) => now >= entry.readyAt - 0.3)
      .sort((a, b) => distance(a, me) - distance(b, me))[0];
    const goal = crown ?? { x: 0, z: 3 };
    const stick = stickOnto(me, goal, profile, rng, R.pin);
    // Nicht im Pulk stehen: Wer fällt, reißt mit.
    const close = game.pins.find((other) => other !== me && distance(other, me) < 1.2);
    if (!close || rng.next() > profile.judgement) return { stick };
    const push = { x: me.x - close.x, z: me.z - close.z };
    return { stick: { x: stick.x * 0.6 + push.x * 0.6, y: stick.y * 0.6 + push.z * 0.6 } };
  }
}

/** Kegelriese für die Fairness-Prüfung (`soloHarness`). */
export const PIN_BOT_ADAPTER = kitBotAdapter(PinLogic, PinBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('a') || action.hold?.includes('a')) game.press(slot);
    if (action.press?.includes('a') || action.release?.includes('a')) game.release(slot);
  },
});

/** Riese rollt sofort und lenkt nie / Kegel bleibt stehen und hüpft nur. */
export const PIN_INTRUDERS = [
  kitIntruder<PinLogic>('stur', 'Lenkt nie nach / hüpft nur auf der Stelle', (game, slot, bot) => {
    if (game.pin(slot)) return { stick: { x: 0, y: 0 }, press: ['a'] };
    return game.ball ? { stick: { x: 0, y: 0 } } : bot.act(game);
  }),
];
