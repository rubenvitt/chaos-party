/**
 * Bot für Dosen-Roboter: sucht einen Roboter aus, zielt dorthin, wo er beim Einschlag sein wird,
 * und wirft möglichst, bevor der Roboter das Kreuz bemerkt.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  steerAim,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { DOSEN_RULES as R, DosenLogic, type Robot, type Thrower } from './logic.ts';

export class DosenBot extends KitBot<DosenLogic> {
  private target: Robot | null = null;
  private throwAt = 0;
  private slip = 0;

  act(game: DosenLogic): BotAction | null {
    const me = game.thrower(this.slot);
    if (!me || !this.looks4()) return null;
    const { profile, rng } = this;
    const now = game.clock.time;
    if (!this.target || !game.isUp(this.target) || game.isDashing(this.target)) {
      this.target = this.choose(game, me);
      this.throwAt = now + profile.reactionMs / 1000;
      this.slip = gaussian(rng) * profile.aimNoise * 2.2;
      this.decisions++;
    }
    const robot = this.target;
    if (!robot) return { stick: { x: 0, y: 0 } };
    const goal = {
      // Vorhalten: So weit läuft er, bis der Ball da ist.
      x: robot.x + game.speedOf(robot) * R.flightS * profile.awareness + this.slip,
      y: R.shelves[robot.shelf] ?? 0,
    };
    const stick = steerAim(me, goal, profile, rng);
    const ready = now >= this.throwAt && me.balls > 0;
    const close = Math.abs(goal.x - me.x) < 0.4 && Math.abs(goal.y - me.y) < 0.5;
    if (!ready || !close || rng.next() < profile.lapse) return { stick };
    this.target = null;
    return { stick, press: ['a'] };
  }

  /** Alle vier Schritte steuern reicht. */
  private step = 0;
  private looks4(): boolean {
    return this.step++ % 4 === 0;
  }

  private choose(game: DosenLogic, me: Thrower): Robot | null {
    const rated = game.robots
      .filter((robot) => game.isUp(robot) && !game.isDashing(robot))
      .map((robot) => {
        const reach = Math.hypot(robot.x - me.x, (R.shelves[robot.shelf] ?? 0) - me.y) / R.aimSpeed;
        // Wo schon ein fremdes Kreuz steht, ist der Roboter gleich weg.
        const taken = game.throwers.some(
          (other) => other !== me && game.robotAt(other.x, other.y) === robot,
        );
        const worth = (R.points[robot.shelf] ?? 1) / (reach + 1.6);
        return { robot, worth: taken ? worth * 0.4 : worth };
      })
      .sort((a, b) => b.worth - a.worth);
    const good = this.rng.next() < this.profile.judgement;
    return rated[good ? 0 : Math.floor(this.rng.next() * rated.length)]?.robot ?? null;
  }
}

/** Dosen-Roboter für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const DOSEN_BOT_ADAPTER = kitBotAdapter(DosenLogic, DosenBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('a')) game.throwBall(slot);
  },
});

export const DOSEN_INTRUDERS = [
  kitIntruder<DosenLogic>('steht', 'Zielt nie, wirft nur', (game, slot) => {
    return (game.thrower(slot)?.balls ?? 0) > 0 ? { press: ['a'] } : null;
  }),
  kitIntruder<DosenLogic>('unten', 'Bleibt auf dem unteren Brett', (game, slot, normal) => {
    const action = normal.act(game);
    const me = game.thrower(slot);
    if (!me) return action;
    const y = Math.sign(R.shelves[0] - me.y);
    const shoots = game.robotAt(me.x, me.y) !== null && me.balls > 0;
    const stick = { x: action?.stick?.x ?? 0, y };
    return action?.stick || shoots ? { stick, ...(shoots ? { press: ['a'] } : {}) } : null;
  }),
];
