/**
 * Bot für Marshmallow-Feuer: pustet, solange die Seite unten noch blass ist, und rechnet mit ein,
 * dass die Glut nachheizt. Zeitgefühl und Blick für Goldbraun hängen vom Können ab.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { GLUT_RULES as R, GlutLogic } from './logic.ts';

export class GlutBot extends KitBot<GlutLogic> {
  private side = '';
  private seenAt = 0;
  private wanted = 70;
  private flip = 0;
  private holding = false;

  act(game: GlutLogic): BotAction | null {
    const me = game.griller(this.slot);
    const now = game.clock.time;
    if (!me) return null;
    const { profile, rng } = this;
    const { side, centered } = game.facing(me.marshmallow);
    const key = `${String(me.marshmallow.id)}:${String(side)}`;
    if (key !== this.side) {
      this.side = key;
      // Die Drehung ist abzusehen, darum braucht der Blick weniger als eine volle Reaktion.
      this.seenAt = now + (profile.reactionMs * 0.4 + Math.abs(gaussian(rng)) * 40) / 1000;
      this.wanted = 78 + gaussian(rng) * (0.1 + 1 - profile.judgement) * 26;
      this.decisions++;
    }
    const brown = me.marshmallow.sides[side] ?? 0;
    // Die Glut heizt nach: vorher aufhören, umso genauer, je besser das Gefühl.
    const after = me.heat * R.toastPerS * R.coolS * 0.8;
    const long = me.blowSince !== null && now - me.blowSince > R.flareAfterS - 0.2;
    const careful = long && this.flip < profile.awareness;
    const blow = now >= this.seenAt && now >= me.readyAt && brown + after < this.wanted;
    const next = blow && !careful && (centered > 0.12 || this.holding);
    if (next === this.holding) return null;
    if (next) this.flip = rng.next();
    this.holding = next;
    return next ? { hold: ['a'] } : { release: ['a'] };
  }
}

/** Marshmallow-Feuer für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const GLUT_BOT_ADAPTER = kitBotAdapter(GlutLogic, GlutBot, {
  apply: (game, slot, action) => {
    if (action.press?.includes('a') || action.hold?.includes('a')) game.blow(slot, true);
    if (action.press?.includes('a') || action.release?.includes('a')) game.blow(slot, false);
  },
});

/** Störer: pustet ohne Pause; pustet stur im Takt, ohne hinzusehen. */
export const GLUT_INTRUDERS = [
  kitIntruder<GlutLogic>('dauerpuster', 'Pustet ohne Pause', (game, slot) =>
    game.griller(slot)?.blowSince === null ? { hold: ['a'] } : null,
  ),
  kitIntruder<GlutLogic>('takt', 'Pustet stur im Takt', (game, slot) => {
    const on = game.clock.time % 1 < 0.5;
    if (on === (game.griller(slot)?.blowSince !== null)) return null;
    return on ? { hold: ['a'] } : { release: ['a'] };
  }),
];
