/**
 * Bot für Wippen-Streit: läuft zum hohen Ende, hält Abstand zur Kante und schubst nach außen, wer
 * davor steht. Gute merken, wenn ihr Ende vor lauter Leuten sinkt, und laufen früh hinüber.
 */
import {
  KitBot,
  gaussian,
  isOut,
  isSafe,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { WIPPE_RULES as R, WippeLogic, type Seesawer } from './logic.ts';

export class WippeBot extends KitBot<WippeLogic> {
  act(game: WippeLogic): BotAction | null {
    const me = game.member(this.slot);
    const now = game.clock.time;
    if (!me || isOut(me) || !this.looks()) return null;
    this.decisions++;
    const { profile, rng } = this;
    const smart = rng.next() < profile.judgement;
    const others = game.crew.filter((who) => who !== me && !isOut(who));
    const load = others.reduce((sum, who) => sum + who.x, 0);
    // Gute rechnen mit dem Gewicht der anderen, die übrigen sehen nur, was gerade oben ist.
    const high = smart && Math.abs(load) > 1.5 ? -Math.sign(load) : -Math.sign(game.tilt) || 1;
    const margin = rng.next() < profile.awareness ? 1.7 : 0.7;
    const outer = others.some((who) => who.x * high > me.x * high && !isSafe(who, now));
    const goal = high * (R.half - (outer ? 0.4 : margin)) + gaussian(rng) * profile.aimNoise * 2;
    const gap = goal - me.x;
    const prey = this.prey(me, others, now, smart);
    if (prey && rng.next() > profile.lapse * 2) {
      return { stick: { x: Math.sign(prey.x - me.x), y: 0 }, press: ['a'] };
    }
    // Wer oft abgelenkt ist, bleibt kurz stehen und rutscht dabei abwärts.
    if (rng.next() < profile.lapse * 2) return { stick: { x: 0, y: 0 } };
    const x = Math.abs(gap) < 0.15 ? 0 : Math.max(-1, Math.min(1, gap * 2));
    return { stick: { x, y: 0 } };
  }

  private prey(me: Seesawer, others: readonly Seesawer[], now: number, smart: boolean) {
    if (now < me.pushReadyAt) return undefined;
    return others.find((who) => {
      const gap = Math.abs(who.x - me.x);
      if (gap > R.push.reach * 0.95 || isSafe(who, now)) return false;
      // Am meisten bringt der Stoß nach außen, nah am glatten Ende.
      const outward = Math.abs(who.x) > Math.abs(me.x);
      return smart ? outward && Math.abs(who.x) > 2.6 : this.rng.next() < 0.4;
    });
  }
}

/** Wippen-Streit für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const WIPPE_BOT_ADAPTER = kitBotAdapter(WippeLogic, WippeBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x);
    if (action.press?.includes('a')) game.push(slot);
  },
});

/** Störer: bleibt in der Mitte stehen und schubst jeden, der vorbeikommt. */
export const WIPPE_INTRUDERS = [
  kitIntruder<WippeLogic>('tuersteher', 'Türsteher (steht in der Mitte)', (game, slot) => {
    const me = game.member(slot);
    return me ? { stick: { x: Math.max(-1, Math.min(1, -me.x)), y: 0 }, press: ['a'] } : null;
  }),
];
