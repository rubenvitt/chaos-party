/**
 * Bot für Kegelkugel-Allee: vergleicht ein paar Plätze quer zur Bahn. Große Kugeln machen einen
 * Platz schlecht, kleine lohnen sich (springen), solange nicht gleich eine große folgt. Kommt eine
 * kleine an, springt er mit dem Taktfehler seines Profils ab.
 */
import {
  KitBot,
  gaussian,
  isStunned,
  kitBotAdapter,
  kitIntruder,
  stickTo,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { KEGEL_RULES as R, KegelLogic, type Ball, type Pin } from './logic.ts';

const SPOTS = 9;

export class KegelBot extends KitBot<KegelLogic> {
  /** Absprung-Zeitfehler je Kugel (s). */
  private readonly slips = new Map<number, number>();

  act(game: KegelLogic): BotAction | null {
    const me = game.pin(this.slot);
    const now = game.clock.time;
    if (!me || me.hearts <= 0 || isStunned(me, now)) return null;
    const known = game.balls.filter((ball) => {
      this.senses.see(ball.id, ball.bornAt);
      this.senses.see(-ball.id, ball.bornAt + 0.7);
      return this.senses.noticed(ball.id, now, true) || this.senses.noticed(-ball.id, now);
    });
    const press = this.jumps(known, me) ? { press: ['a'] as const } : {};
    if (!this.looks()) return 'press' in press ? press : null;
    if (this.rng.next() < this.profile.lapse) return press;
    const rated = Array.from({ length: SPOTS }, (_, n) => (n / (SPOTS - 1) - 0.5) * 2 * R.halfX)
      .concat(me.x)
      .map((x) => ({ x, value: this.rate(known, me, x) }))
      .sort((a, b) => b.value - a.value);
    const good = this.rng.next() < this.profile.judgement;
    const pick = rated[good ? 0 : Math.floor(this.rng.next() * 3)];
    this.decisions++;
    const to = { x: pick?.x ?? me.x, z: 0 };
    return { stick: stickTo(me, to, this.profile, this.rng, 0.25), ...press };
  }

  private rate(known: readonly Ball[], me: Pin, x: number): number {
    const walkS = Math.abs(x - me.x) / R.speed;
    let value = -walkS * 0.6;
    for (const ball of known) {
      const eta = (ball.z - me.z) / ball.speed;
      if (eta < -0.15) continue;
      const reach = ball.radius * 0.8 + R.bodyRadius * 0.7 + 0.2;
      // Wo steht der Bot, wenn die Kugel da ist?
      const walked = Math.min(Math.abs(x - me.x), Math.max(0, eta) * R.speed);
      const at = me.x + Math.sign(x - me.x) * walked;
      if (Math.abs(ball.x - at) > reach) continue;
      value += ball.big ? -6 / (0.5 + Math.max(0, eta)) : 1.2;
    }
    return value;
  }

  private jumps(known: readonly Ball[], me: Pin): boolean {
    return known.some((ball) => {
      if (ball.big || Math.abs(ball.x - me.x) > ball.radius + 0.4) return false;
      let slip = this.slips.get(ball.id);
      if (slip === undefined) {
        slip = (gaussian(this.rng) * this.profile.timingSdMs * 1.6) / 1000;
        if (this.rng.next() < this.profile.lapse) slip = -1;
        this.slips.set(ball.id, slip);
      }
      const eta = (ball.z - me.z) / ball.speed;
      return eta > 0 && eta < 0.22 + slip;
    });
  }
}

/** Kegelkugel-Allee für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const KEGEL_BOT_ADAPTER = kitBotAdapter(KegelLogic, KegelBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('a')) game.hop(slot);
  },
});

/** Störer: steht still und hüpft nur (weicht großen Kugeln nie aus). */
export const KEGEL_INTRUDERS = [
  kitIntruder<KegelLogic>('huepfer', 'Hüpfer (läuft nie)', (game, _slot, normal) => {
    const action = normal.act(game);
    return { stick: { x: 0, y: 0 }, ...(action?.press ? { press: action.press } : {}) };
  }),
];
