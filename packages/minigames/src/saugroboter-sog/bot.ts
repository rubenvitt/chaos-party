/**
 * Bot für Saugroboter-Sog: wählt Murmeln nach Wert und Weg, meidet solche dicht am Maul und lenkt
 * gegen den Luftzug an. Merkt er, dass er zu nah gerät, läuft er weg. Brummt der Roboter, stellt
 * sich gutes Urteil dicht daneben, weil dort gleich die Beute herausfliegt.
 */
import {
  KitBot,
  distance,
  kitBotAdapter,
  kitIntruder,
  stickTo,
  type BotAction,
  type Point,
} from '@chaos-party/minigame-kit';
import { SAUG_RULES as R, SaugLogic } from './logic.ts';

export class SaugBot extends KitBot<SaugLogic> {
  act(game: SaugLogic): BotAction | null {
    const me = game.sweeper(this.slot);
    const now = game.clock.time;
    if (!me || game.isOut(me) || !this.looks()) return null;
    const { robot } = game;
    const good = this.rng.next() < this.profile.judgement;
    const aware = this.rng.next() < this.profile.awareness;
    const gap = distance(me, robot);
    const wind = game.wind(me);
    this.decisions++;
    const flee = robot.mode === 'suck' && gap < (good ? 2.5 : 2);
    if (flee && aware) {
      const away = { x: me.x * 2 - robot.x, z: me.z * 2 - robot.z };
      if (Math.abs(away.x) > R.halfX) away.z += away.z < 0 ? 2 : -2;
      return { stick: stickTo(me, away, this.profile, this.rng, 0) };
    }
    const options = game.marbles
      .filter((marble) => {
        this.senses.see(marble.id, marble.bornAt);
        return this.senses.noticed(marble.id, now);
      })
      .map((marble) => {
        const reach = distance(me, marble);
        const mouth = distance(marble, robot);
        const risky = robot.mode === 'suck' && mouth < (good ? 2.4 : 1.6);
        const rival = game.sweepers.some((o) => o !== me && distance(o, marble) < reach - 0.3);
        const value = (marble.gold ? R.goldPoints : 1) * (rival ? 0.5 : 1) * (risky ? 0.05 : 1);
        return { marble, worth: value / (reach / R.speed + 0.35) };
      })
      .sort((a, b) => b.worth - a.worth);
    if (robot.mode === 'warn' && good && (options[0]?.worth ?? 0) < 1.2) {
      return this.go(me, robot, wind, 1.9);
    }
    const pick = options[good ? 0 : Math.floor(this.rng.next() * Math.min(3, options.length))];
    return this.go(me, pick?.marble ?? { x: -robot.x, z: -robot.z }, wind, 0.1);
  }

  private go(me: Point, to: Point, wind: Point, stopAt: number): BotAction {
    const lead = 0.3 * this.profile.awareness;
    const aim = { x: to.x - wind.x * lead, z: to.z - wind.z * lead };
    return { stick: stickTo(me, aim, this.profile, this.rng, stopAt) };
  }
}

/** Saugroboter-Sog für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const SAUG_BOT_ADAPTER = kitBotAdapter(SaugLogic, SaugBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
  },
});

/** Störer: hält sich immer dicht am Roboter und lebt von der Beute. */
export const SAUG_INTRUDERS = [
  kitIntruder<SaugLogic>('klette', 'Klette (immer dicht am Roboter)', (game, slot) => {
    const me = game.sweeper(slot);
    if (!me) return null;
    const gap = Math.max(0.1, distance(me, game.robot));
    const side = gap > 2.4 ? 1 : -1;
    const { robot } = game;
    return { stick: { x: ((robot.x - me.x) / gap) * side, y: ((robot.z - me.z) / gap) * side } };
  }),
];
