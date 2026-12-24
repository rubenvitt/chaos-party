/**
 * Bot für Kletterbaum: sucht sich den nächsten Ast, zu dem die Kraft noch reicht, verschnauft dort
 * und hält sich fest, wenn es über ihm raschelt. Schwache Bots überschätzen ihre Kraft.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { KLETTER_RULES, KletterLogic, type Branch, type Climber } from './logic.ts';

const R = KLETTER_RULES;

export class KletterBot extends KitBot<KletterLogic> {
  private goal: Branch | null = null;
  private resting = false;
  private enough = 0.9;
  private clinging = false;

  act(game: KletterLogic): BotAction | null {
    const { profile, rng } = this;
    const me = game.climber(this.slot);
    if (!me) return null;
    const now = game.clock.time;
    for (const { id } of game.falls) this.senses.see(id, now);
    const danger = game.falls.some(
      ({ id, x, at }) =>
        now <= at + 0.1 &&
        at - now < 0.55 &&
        Math.abs(x - me.x) < R.nuts.halfX + 0.3 &&
        this.senses.noticed(id, now, true),
    );
    if (danger !== this.clinging) {
      this.clinging = danger;
      return danger ? { hold: ['a'] } : { release: ['a'] };
    }
    if (danger || !this.looks()) return null;
    if (this.resting) {
      const lost = me.on === null && me.distance > 0.2;
      if (me.power < this.enough && !lost) return { stick: { x: 0, y: 0 } };
      this.resting = false;
      this.goal = null;
    }
    if (!this.goal || this.goal.broken || this.goal.y < me.distance - 0.4) {
      this.goal = this.choose(game, me);
      this.enough = 0.72 + rng.next() * 0.25;
      this.decisions++;
    }
    const { goal } = this;
    if (!goal) return { stick: { x: 0, y: 1 } };
    const [dx, dy] = [goal.x - me.x, goal.y - me.distance];
    if (Math.abs(dx) < 0.75 && Math.abs(dy) < 0.4) {
      this.resting = true;
      return { stick: { x: 0, y: 0 } };
    }
    const angle = Math.atan2(dy, dx) + gaussian(rng) * profile.aimNoise * 0.6;
    return { stick: { x: Math.cos(angle), y: Math.sin(angle) } };
  }

  /** Der höchste Ast in Reichweite; dicke sind lieber. Können zeigt sich an der Schätzung. */
  private choose(game: KletterLogic, me: Climber): Branch | null {
    const { profile, rng } = this;
    const sure = 0.88 + gaussian(rng) * 0.35 * (1.05 - profile.judgement);
    const range = (me.power / R.tire) * R.speed * sure;
    if (me.distance + range > R.course) return null;
    const open = game.branches.filter(
      (branch) =>
        !branch.broken &&
        branch.y > me.distance + 1 &&
        Math.hypot(branch.x - me.x, branch.y - me.distance) < range,
    );
    const worth = ({ y, x, thin }: Branch) => y - Math.abs(x - me.x) * 0.3 - (thin ? 2.2 : 0);
    if (open.length > 0) return open.reduce((best, b) => (worth(b) > worth(best) ? b : best));
    return game.branches.find(({ y, broken }) => !broken && y > me.distance + 0.6) ?? null;
  }
}

/** Kletterbaum für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const KLETTER_BOT_ADAPTER = kitBotAdapter(KletterLogic, KletterBot, {
  apply: (game, slot, { stick, hold, press, release }) => {
    if (stick) game.steer(slot, stick.x, stick.y);
    if (hold?.includes('a') || press?.includes('a')) game.cling(slot, true);
    if (press?.includes('a') || release?.includes('a')) game.cling(slot, false);
  },
});

export const KLETTER_INTRUDERS = [
  kitIntruder<KletterLogic>('gipfelstuermer', 'Klettert ohne Pause', () => ({
    stick: { x: 0, y: 1 },
  })),
  kitIntruder<KletterLogic>('ast-hocker', 'Rastet auf jedem Ast ganz', (game, slot) => {
    const me = game.climber(slot);
    const rest = me && game.branchNear(me) && me.power < 0.95;
    return { stick: { x: 0, y: rest ? 0 : 1 } };
  }),
];
