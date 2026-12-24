/**
 * Bot für Hüpfburg-Hoppla: stellt sich zwischen Gegner und Mitte und plumpst, wenn jemand gleich
 * daneben landet und dabei nach außen flöge. Wird er selbst hochgeworfen, lenkt er zum nächsten
 * Stern und vor der Landung zurück in die Burg.
 */
import {
  KitBot,
  distance,
  isOut,
  kitBotAdapter,
  kitIntruder,
  stickTo,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { BURG_RULES as R, BurgLogic, type Hopper } from './logic.ts';

export class BurgBot extends KitBot<BurgLogic> {
  act(game: BurgLogic): BotAction | null {
    const me = game.hopper(this.slot);
    const now = game.clock.time;
    if (!me || isOut(me) || !this.looks()) return null;
    this.decisions++;
    const { profile, rng } = this;
    const flying = me.apex > R.hop.apex && now < me.hopAt + me.airS;
    if (flying) {
      const left = me.hopAt + me.airS - now;
      const r = Math.hypot(me.x + me.vx * left * 0.6, me.z + me.vz * left * 0.6);
      const wary = rng.next() < profile.awareness;
      if (wary && r > R.radius - 0.4 + left * 1.6) {
        return { stick: stickTo(me, { x: 0, z: 0 }, profile, rng) };
      }
      const star = [...game.stars].sort((a, b) => distance(a, me) - distance(b, me))[0];
      if (star && distance(star, me) < 2.8 && game.height(me) > 0.8) {
        return { stick: stickTo(me, star, profile, rng, 0.2) };
      }
      return { stick: stickTo(me, { x: 0, z: 0 }, profile, rng, 1.5) };
    }
    const smart = rng.next() < profile.judgement;
    const prey = this.prey(game, me, smart);
    if (!prey) return { stick: stickTo(me, { x: 0, z: 0 }, profile, rng, 0.8) };
    const r = Math.hypot(prey.x, prey.z);
    const inward = smart && r > 0.3 ? Math.min(0.9, 1.1 / r) : 0;
    const to = { x: prey.x * (1 - inward), z: prey.z * (1 - inward) };
    const press = this.plumps(game, me, prey, now, smart) ? { press: ['a'] as const } : {};
    return { stick: stickTo(me, to, profile, rng, 0.3), ...press };
  }

  private prey(game: BurgLogic, me: Hopper, smart: boolean): Hopper | undefined {
    const worth = (who: Hopper) => distance(me, who) - (smart ? Math.hypot(who.x, who.z) * 0.7 : 0);
    return game.hoppers
      .filter((who) => who !== me && !isOut(who))
      .sort((a, b) => worth(a) - worth(b))[0];
  }

  /** Trifft der Plumps, und fliegt das Opfer dann eher raus als zu den Sternen? */
  private plumps(game: BurgLogic, me: Hopper, prey: Hopper, now: number, smart: boolean): boolean {
    if (distance(me, prey) > R.waveRadius * 0.9 || this.rng.next() < this.profile.lapse)
      return false;
    if (!smart) return this.rng.next() < 0.25;
    const landsAt = prey.hopAt + prey.airS;
    const inTime = Math.abs(landsAt - now - R.plump.dropS) < 0.14 || game.height(prey) < 0.2;
    return inTime;
  }
}

/** Hüpfburg-Hoppla für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const BURG_BOT_ADAPTER = kitBotAdapter(BurgLogic, BurgBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('a')) game.plump(slot);
  },
});

/** Störer: bleibt in der Mitte und hofft auf Freiflüge. */
export const BURG_INTRUDERS = [
  kitIntruder<BurgLogic>('gast', 'Fluggast (plumpst nie)', (game, _slot, normal) => {
    const action = normal.act(game);
    return action?.stick ? { stick: action.stick } : null;
  }),
];
