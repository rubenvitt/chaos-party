/**
 * Bot für Ameisenstraße: läuft zum Fähnchen und bleibt auf einer Ameise, solange sie ihn näher
 * bringt. Gute Bots machen um Beeren-Ameisen einen Bogen.
 */
import {
  distance,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  noisyStick,
  polar,
  type BotAction,
  type Point,
} from '@chaos-party/minigame-kit';
import { AmeisenLogic, type Walker } from './logic.ts';

export class AmeisenBot extends KitBot<AmeisenLogic> {
  act(game: AmeisenLogic): BotAction | null {
    const me = game.walker(this.slot);
    if (!me || !this.looks()) return null;
    const flag = game.flagFor(me);
    if (!flag) return null;
    const { profile, rng } = this;
    const [dx, dz] = [flag.x - me.x, flag.z - me.z];
    if (me.ant) {
      // Meist lenkt er weiter zum Fähnchen und steigt so von selbst ab. Manchmal träumt er.
      if (rng.next() < 0.3 * (1 - profile.judgement)) return { stick: { x: 0, y: 0 } };
      this.decisions++;
      return { stick: noisyStick(Math.atan2(dz, dx), profile, rng) };
    }
    const dodge = this.dodge(game, me);
    return { stick: noisyStick(Math.atan2(dz + dodge.z, dx + dodge.x), profile, rng) };
  }

  /** Weg von der nächsten Beeren-Ameise, wenn er sie bemerkt. */
  private dodge(game: AmeisenLogic, me: Walker): Point {
    if (this.rng.next() > this.profile.awareness + 0.15) return { x: 0, z: 0 };
    for (const ant of game.ants) {
      if (!ant.berry || ant.rider !== null) continue;
      const dir = game.dirOf(ant);
      const at = polar(ant.angle, ant.radius);
      const soon = { x: at.x + dir.x * 1.2, z: at.z + dir.z * 1.2 };
      const gap = distance(soon, me);
      if (gap > 1.9) continue;
      const push = (2.2 - gap) * 5;
      return { x: ((me.x - soon.x) / gap) * push, z: ((me.z - soon.z) / gap) * push };
    }
    return { x: 0, z: 0 };
  }
}

/** Ameisenstraße für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const AMEISEN_BOT_ADAPTER = kitBotAdapter(AmeisenLogic, AmeisenBot, {
  apply: (game, slot, { stick }) => {
    if (stick) game.steer(slot, stick.x, stick.y);
  },
});

export const AMEISEN_INTRUDERS = [
  kitIntruder<AmeisenLogic>('schnurgerade', 'Hält immer stur aufs Fähnchen', (game, slot) => {
    const me = game.walker(slot);
    const flag = me && game.flagFor(me);
    if (!me || !flag) return null;
    const away = Math.hypot(flag.x - me.x, flag.z - me.z) || 1;
    return { stick: { x: (flag.x - me.x) / away, y: (flag.z - me.z) / away } };
  }),
  kitIntruder<AmeisenLogic>('mitfahrer', 'Steigt auf und nie wieder ab', (game, slot) =>
    game.walker(slot)?.ant ? { stick: { x: 0, y: 0 } } : { stick: { x: 1, y: 0 } },
  ),
];
