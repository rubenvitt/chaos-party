/**
 * Bot für Badewannen-Wellen: paddelt auf die Innenseite einer Entengruppe, damit seine Welle sie
 * färbt und zugleich vom Abfluss wegschiebt. Gluckert der Stöpsel, hält er selbst Abstand zur
 * Mitte. Schlechtes Urteil klatscht einfach bei der nächsten Ente.
 */
import {
  KitBot,
  distance,
  isOut,
  kitBotAdapter,
  kitIntruder,
  stickTo,
  type BotAction,
  type Point,
} from '@chaos-party/minigame-kit';
import { WANNE_RULES as R, WannenLogic, type Bather } from './logic.ts';

const SAFE_RING = 3.6;

export class WannenBot extends KitBot<WannenLogic> {
  act(game: WannenLogic): BotAction | null {
    const me = game.bather(this.slot);
    const now = game.clock.time;
    if (!me || isOut(me) || !this.looks()) return null;
    this.decisions++;
    const { profile, rng } = this;
    const smart = rng.next() < profile.judgement;
    const press =
      now >= me.splashReadyAt &&
      this.gain(game, me, game.reach(me)) >= (smart ? 1.6 : 0.4) &&
      rng.next() > profile.lapse * 3;
    const r = Math.max(0.1, Math.hypot(me.x, me.z));
    const wary = rng.next() < profile.awareness;
    let stick = stickTo(me, this.goal(game, me, smart), profile, rng, 0.25);
    // Gluckert der Stöpsel, hält man Abstand vom Abfluss.
    if (game.phase !== 'calm' && wary) {
      stick = stickTo(
        me,
        { x: (me.x / r) * SAFE_RING, z: (me.z / r) * SAFE_RING },
        profile,
        rng,
        0.2,
      );
    }
    return press ? { stick, press: ['a'] } : { stick };
  }

  /** Was ein Klatscher hier brächte: fremde Enten färben, eigene nach außen schieben. */
  private gain(game: WannenLogic, me: Point, reach: number): number {
    let sum = 0;
    for (const duck of game.ducks) {
      const gap = distance(duck, me);
      if (duck.sunk || gap > reach * 0.9) continue;
      const outward = Math.hypot(duck.x, duck.z) > Math.hypot(me.x, me.z) ? 0.4 : -0.3;
      sum += (duck.owner === this.slot ? 0 : 0.8) + outward;
    }
    return sum;
  }

  private goal(game: WannenLogic, me: Bather, smart: boolean): Point {
    const open = game.ducks.filter((duck) => !duck.sunk && duck.owner !== this.slot);
    if (!smart) {
      return open[Math.floor(this.rng.next() * open.length)] ?? { x: 0, z: 0 };
    }
    const spots = game.ducks
      .filter((duck) => !duck.sunk)
      .map((duck) => ({ x: duck.x * 0.6, z: duck.z * 0.6 }));
    const worth = (at: Point) => this.gain(game, at, R.wave.big) - distance(at, me) * 0.5;
    return spots.sort((a, b) => worth(b) - worth(a))[0] ?? { x: 0, z: 0 };
  }
}

/** Badewannen-Wellen für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const WANNE_BOT_ADAPTER = kitBotAdapter(WannenLogic, WannenBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('a')) game.splash(slot);
  },
});

/** Störer: bleibt in einer Ecke und klatscht nur dort. */
export const WANNE_INTRUDERS = [
  kitIntruder<WannenLogic>('ecke', 'Eckensteher (klatscht nur in der Ecke)', (game, slot) => {
    const me = game.bather(slot);
    if (!me) return null;
    return { stick: { x: me.x < 0 ? -0.7 : 0.7, y: me.z < 0 ? -0.7 : 0.7 }, press: ['a'] };
  }),
];
