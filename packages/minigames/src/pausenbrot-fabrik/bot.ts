/**
 * Bot für Pausenbrot-Fabrik: holt, was auf der Karte als Nächstes kommt, und dreht sich dann zum
 * eigenen Tresen. Könner werfen, sobald die Richtung stimmt; Neulinge tragen lieber oder werfen
 * schief. Störenfriede werfen Falsches auf das Brot der Führung.
 */
import {
  KitBot,
  distance,
  headingOf,
  kitBotAdapter,
  kitIntruder,
  stickOnto,
  wrapAngle,
  type BotAction,
  type Point,
} from '@chaos-party/minigame-kit';
import { BROT_RULES as R, BrotLogic, CRATES } from './logic.ts';

export class BrotBot extends KitBot<BrotLogic> {
  private want = -1;
  private mind = 0;

  act(game: BrotLogic): BotAction | null {
    const { profile, rng, slot } = this;
    const me = game.cook(slot);
    const own = game.counter(slot);
    if (!me || !own || !this.looks()) return null;
    const next = own.desk.open[0] ?? 0;
    if (next !== this.want && rng.next() < 0.5) {
      // Neulinge lesen die Karte manchmal falsch.
      this.want = next;
      this.mind = rng.next() < (1 - profile.judgement) * 0.2 ? (own.desk.wants[0] ?? next) : next;
    }
    if (me.held !== null) {
      const leader = game.board.leader();
      const prank = leader !== null && leader !== slot && rng.next() < (profile.mischief ?? 0);
      const right = me.held === next;
      const target = !right && prank ? game.counter(leader) : own;
      if (!right && !prank) {
        // Falsches zurücktauschen.
        this.mind = next;
        return this.fetch(game, me);
      }
      return this.serve(me, target ?? own);
    }
    return this.fetch(game, me);
  }

  private fetch(game: BrotLogic, me: Point): BotAction {
    const crate = CRATES[this.mind] ?? CRATES[0] ?? { x: 0, z: 0, kind: 0 };
    const stick = stickOnto(me, crate, this.profile, this.rng, R.walk.speed);
    const near = distance(me, crate) < R.reach + 0.9 && (game.stock[crate.kind] ?? 0) > 0;
    if (!near || this.rng.next() < this.profile.lapse) return { stick };
    this.decisions++;
    return { stick, press: ['a'] };
  }

  private serve(me: Point & { readonly heading: number }, to: Point): BotAction {
    const { profile, rng } = this;
    const stick = stickOnto(me, to, profile, rng, R.walk.speed);
    const off = Math.abs(wrapAngle(headingOf(to.x - me.x, to.z - me.z) - me.heading));
    const wide = R.catchWide / Math.max(1, distance(me, to));
    const sure = off < wide * (0.8 + (1 - profile.judgement) * 0.9);
    if (!sure || rng.next() > profile.judgement * 0.9) return { stick };
    this.decisions++;
    return { stick, press: ['b'] };
  }
}

export const BROT_BOT_ADAPTER = kitBotAdapter(BrotLogic, BrotBot, {
  apply: (game, slot, { press, stick }) => {
    if (stick) game.steer(slot, stick.x, stick.y);
    if (press?.includes('a')) game.take(slot);
    if (press?.includes('b')) game.toss(slot);
  },
});

export const BROT_INTRUDERS = [
  kitIntruder<BrotLogic>('traeger', 'Wirft nie', (game, _slot, normal) => {
    const action = normal.act(game);
    return action?.press?.includes('b') ? { ...action, press: [] } : action;
  }),
  kitIntruder<BrotLogic>('werfer', 'Bewirft nur die Führung', (game, slot, normal) => {
    const me = game.cook(slot);
    const leader = game.board.leader();
    const to = leader === null || leader === slot ? undefined : game.counter(leader);
    if (!me || !to || me.held === null) return normal.act(game);
    const off = Math.abs(wrapAngle(headingOf(to.x - me.x, to.z - me.z) - me.heading));
    const stick = stickOnto(me, to, normal.profile, { next: () => 0.5 } as never, R.walk.speed);
    return off < 0.2 ? { stick, press: ['b'] } : { stick };
  }),
];
