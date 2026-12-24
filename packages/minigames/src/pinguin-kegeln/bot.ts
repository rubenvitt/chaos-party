/**
 * Bot für Pinguin-Kegeln: wählt Kegel oder Pinguin, rechnet seinen Schwung heraus (gutes Urteil)
 * und gibt Gas. Bandenstöße nimmt er mit, wie sie kommen.
 */
import {
  KitBot,
  distance,
  isSafe,
  kitBotAdapter,
  kitIntruder,
  noisyStick,
  type BotAction,
  type Point,
} from '@chaos-party/minigame-kit';
import { KegelLogic, type Penguin } from './logic.ts';

export class KegelBot extends KitBot<KegelLogic> {
  act(game: KegelLogic): BotAction | null {
    const me = game.penguin(this.slot);
    if (!me || !this.looks()) return null;
    this.decisions++;
    const smart = this.rng.next() < this.profile.judgement;
    const goal = this.goal(game, me, smart);
    const [dx, dz] = [goal.x - me.x, goal.z - me.z];
    // Gute steuern gegen ihren seitlichen Schwung, sonst schießt man am Ziel vorbei.
    const gap = Math.max(0.3, Math.hypot(dx, dz));
    const wish = smart ? 8 : 16;
    const angle = Math.atan2((dz / gap) * wish - me.vz, (dx / gap) * wish - me.vx);
    return { stick: noisyStick(angle, this.profile, this.rng) };
  }

  private goal(game: KegelLogic, me: Penguin, smart: boolean): Point {
    const now = game.clock.time;
    const pins = game.pins.filter((pin) => pin.downAt === null);
    const rivals = game.penguins.filter((who) => who !== me && !isSafe(who, now));
    if (!smart) {
      const all: readonly Point[] = [...pins, ...rivals];
      return all[Math.floor(this.rng.next() * all.length)] ?? { x: 0, z: 0 };
    }
    // Was in Fahrtrichtung liegt, ist schneller da als das Nächste im Rücken.
    const ahead = { x: me.x + me.vx * 0.5, z: me.z + me.vz * 0.5 };
    const cost = (at: Point) => distance(at, ahead) - ('gold' in at && at.gold ? 5 : 0);
    return [...pins, ...rivals].sort((a, b) => cost(a) - cost(b))[0] ?? { x: 0, z: 0 };
  }
}

/** Pinguin-Kegeln für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const PINGUIN_BOT_ADAPTER = kitBotAdapter(KegelLogic, KegelBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
  },
});

/** Störer: prallt nur zwischen den Banden hin und her. */
export const PINGUIN_INTRUDERS = [
  kitIntruder<KegelLogic>('flipper', 'Flipperkugel (nur Bande zu Bande)', (game, slot) => {
    const me = game.penguin(slot);
    if (!me) return null;
    return { stick: { x: me.vx >= 0 ? 0.9 : -0.9, y: me.vz >= 0 ? 0.4 : -0.4 } };
  }),
];
