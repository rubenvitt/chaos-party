/**
 * Bot für Geist im Schrank: Suchende kennen nur, was alle sehen (Hauch und sichtbaren Geist),
 * leuchten dorthin und blitzen, wenn es nah spukt. Der Geist schleicht hinter jemanden, dessen
 * Lampe wegzeigt, und flieht aus dem Licht.
 */
import {
  distance,
  gaussian,
  isStunned,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  noisyStick,
  stickTo,
  type BotAction,
  type Point,
} from '@chaos-party/minigame-kit';
import { GHOST_RULES as R, GhostLogic, type Seeker } from './logic.ts';

export class GhostBot extends KitBot<GhostLogic> {
  private guess: Point = { x: 0, z: 0 };
  private guessFrom = -1;

  act(game: GhostLogic): BotAction | null {
    if (!this.looks()) return null;
    const me = game.seeker(this.slot);
    return me ? this.search(game, me) : this.haunt(game);
  }

  private haunt(game: GhostLogic): BotAction {
    const { profile, rng } = this;
    const { ghost } = game;
    const now = game.clock.time;
    const brave =
      game.glowShare < (now >= ghost.booReadyAt ? 0.45 + profile.judgement * 0.25 : 0.35);
    if (ghost.lit && !brave && rng.next() < profile.awareness) {
      // Aus dem Licht: quer weg von der Lampe, die leuchtet.
      const lamp = game.seekers.find((who) => who.slot === ghost.litBy);
      const angle = Math.atan2(ghost.z - (lamp?.z ?? 0), ghost.x - (lamp?.x ?? 0));
      const side = this.slot % 2 === 0 ? 1.2 : -1.2;
      return { stick: noisyStick(angle + side, profile, rng) };
    }
    const prey = game.seekers
      .filter((who) => now >= who.safeUntil)
      .map((who) => {
        const behind = {
          x: who.x - Math.sin(who.heading) * 1.1,
          z: who.z - Math.cos(who.heading) * 1.1,
        };
        return { who, behind, d: distance(behind, ghost) };
      })
      .sort((a, b) => a.d - b.d)[0];
    if (!prey) return { stick: stickTo(ghost, { x: 0, z: 0 }, profile, rng, 1) };
    const stick = stickTo(ghost, prey.behind, profile, rng, 0.2);
    // Wer die Entfernung schlecht schätzt, spukt ins Leere und verrät sich dabei.
    const guess = distance(prey.who, ghost) + gaussian(rng) * profile.aimNoise * 9;
    const close = guess < R.boo - 0.15;
    return close && now >= ghost.booReadyAt ? { stick, press: ['a'] } : { stick };
  }

  private search(game: GhostLogic, me: Seeker): BotAction | null {
    const { profile, rng } = this;
    const now = game.clock.time;
    if (isStunned(me, now)) return null;
    const { ghost, trail } = game;
    if (game.isVisible) {
      this.guess = { x: ghost.x, z: ghost.z };
      this.guessFrom = now;
    } else if (trail.at > this.guessFrom) {
      // Nach dem Hauch schätzen, wohin er weiterzieht: meist auf jemanden zu.
      this.guessFrom = trail.at;
      const drift = (1.2 - profile.judgement) * 2;
      const pull = profile.judgement * 0.35;
      this.guess = {
        x: trail.x + (me.x - trail.x) * pull + (rng.next() - 0.5) * drift,
        z: trail.z + (me.z - trail.z) * pull + (rng.next() - 0.5) * drift,
      };
    }
    const gap = distance(this.guess, me);
    const stick = stickTo(me, this.guess, profile, rng, 0);
    // Nah dran nur leuchten statt hineinzulaufen.
    const slow = gap < 2 ? 0.25 : 1;
    const flashes =
      gap < R.flashR - 0.5 && now >= me.flashReadyAt && rng.next() < 0.15 + profile.judgement * 0.4;
    const lean = { x: stick.x * slow, y: stick.y * slow };
    return flashes ? { stick: lean, press: ['a'] } : { stick: lean };
  }
}

/** Geist im Schrank für die Fairness-Prüfung (`soloHarness`). */
export const GHOST_BOT_ADAPTER = kitBotAdapter(GhostLogic, GhostBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('a')) game.press(slot);
  },
});

/** Dreht sich nur im Kreis: als Geist wie als Suchende. */
export const GHOST_INTRUDERS = [
  kitIntruder<GhostLogic>('kreisel', 'Läuft nur im Kreis', (game) => {
    const angle = game.clock.time * 2.2;
    return { stick: { x: Math.cos(angle), y: Math.sin(angle) }, press: ['a'] };
  }),
];
