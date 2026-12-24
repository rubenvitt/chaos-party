/**
 * Bot für Teppich-Zieher: steht am liebsten allein auf einem Teppich. Wackelt der, bemerkt er es
 * nach seiner Reaktionszeit und rennt in den Ziehenden hinein (nah) oder springt herunter. Ist ein
 * besetzter Teppich in Reichweite und niemand nah genug, um ihn umzurennen, zieht er.
 */
import {
  KitBot,
  distance,
  isSafe,
  isStunned,
  kitBotAdapter,
  kitIntruder,
  stickTo,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { TeppichLogic, type Tugger } from './logic.ts';

export class TeppichBot extends KitBot<TeppichLogic> {
  act(game: TeppichLogic): BotAction | null {
    const me = game.tugger(this.slot);
    const now = game.clock.time;
    if (!me || isStunned(me, now) || me.pulling !== null || !this.looks()) return null;
    this.decisions++;
    const { profile, rng } = this;
    const under = game.rugUnder(me);
    const thief = game.tuggers.find((who) => {
      if (who === me || who.pulling === null) return false;
      const key = Math.round(who.pullAt * 60) * 4 + who.slot;
      this.senses.see(key, who.pullAt);
      return this.senses.noticed(key, now, true);
    });
    if (thief) {
      const mine = thief.pulling === under?.id;
      const left = thief.pullAt + game.pullSeconds - now;
      const reachable = distance(thief, me) - 1 < left * 3.6 && !isSafe(thief, now);
      if (reachable && (mine || distance(thief, me) < 2.4)) {
        return { stick: stickTo(me, thief, profile, rng, 0) };
      }
      if (mine) {
        const away = { x: me.x * 2 - under.x + 0.1, z: me.z * 2 - under.z };
        return { stick: stickTo(me, away, profile, rng, 0) };
      }
    }
    // Wer oft abgelenkt ist, bleibt kurz stehen, statt den nächsten Teppich zu suchen.
    if (!under && rng.next() < profile.lapse * 3) return { stick: { x: 0, y: 0 } };
    if (this.pulls(game, me, now)) return { stick: { x: 0, y: 0 }, hold: ['a'] };
    return { stick: this.walk(game, me) };
  }

  private pulls(game: TeppichLogic, me: Tugger, now: number): boolean {
    if (now < me.pullReadyAt) return false;
    const rug = game.rugInReach(me);
    if (!rug) return false;
    const smart = this.rng.next() < this.profile.judgement;
    const victim = game.ownerOf(rug);
    if (!smart) return this.rng.next() < 0.25;
    const worthy = victim !== null && !isSafe(victim, now + game.pullSeconds);
    // Aus der Ferne ziehen: Wer nah ist, rennt einen vorher um.
    const close = game.tuggers.some(
      (who) => who !== me && !isStunned(who, now) && distance(who, me) < 1.9,
    );
    return worthy && !close && this.rng.next() < 0.6;
  }

  /** Zum nächsten freien Teppich, sonst zu dem mit der schwächsten Besetzung. */
  private walk(game: TeppichLogic, me: Tugger) {
    const worth = (rug: TeppichLogic['rugs'][number]) => {
      const owner = game.ownerOf(rug);
      return distance(rug, me) + (owner && owner !== me ? 3.5 : 0);
    };
    const rug = [...game.rugs].sort((a, b) => worth(a) - worth(b))[0];
    return stickTo(me, rug ?? { x: 0, z: 0 }, this.profile, this.rng, 0.25);
  }
}

/** Teppich-Zieher für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const TEPPICH_BOT_ADAPTER = kitBotAdapter(TeppichLogic, TeppichBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.hold?.includes('a')) game.grab(slot);
    if (action.release?.includes('a')) game.release(slot);
  },
});

/** Störer: zieht pausenlos bzw. zieht nie. */
export const TEPPICH_INTRUDERS = [
  kitIntruder<TeppichLogic>('dauerzieher', 'Dauerzieher (zieht pausenlos)', (_g, _s, normal) => ({
    ...normal.act(_g),
    hold: ['a'],
  })),
  kitIntruder<TeppichLogic>('brav', 'Brav (zieht nie)', (game, _slot, normal) => {
    const action = normal.act(game);
    return action?.hold ? null : action;
  }),
];
