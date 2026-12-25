/**
 * Bot für Drachensteigen: hält gegen Neigung und Drehung, je besser, desto vorausschauender. Vor
 * einer angekündigten Böe lehnt er sich dagegen, und zu nahen Nachbarn weicht er aus.
 */
import {
  KitBot,
  gaussian,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { KITE_RULES, KiteLogic, type Kite } from './logic.ts';

const R = KITE_RULES;

export class KiteBot extends KitBot<KiteLogic> {
  private ticks = 0;

  act(game: KiteLogic): BotAction | null {
    const me = game.kite(this.slot);
    if (!me) return null;
    const { profile, rng } = this;
    // Balancieren ist ein Dauerreflex: öfter hinschauen als bei neuen Signalen.
    if (this.ticks++ % Math.max(3, Math.round(profile.reactionMs / 45)) !== 0) return null;
    const ahead = 0.12 + profile.judgement * 0.2;
    const lean = me.tilt + me.spin * ahead;
    const want = this.lean(game, me);
    let stick = -(lean - want) * 2.6;
    const { gust } = game;
    if (gust && rng.next() < profile.awareness) {
      const near = game.clock.time > gust.at - 0.15;
      stick -= gust.way * (near ? 0.62 : 0.12);
    }
    stick += gaussian(rng) * profile.aimNoise * 1.3;
    if (Math.abs(stick) > 0.6) this.decisions++;
    return { stick: { x: Math.max(-1, Math.min(1, stick)), y: 0 } };
  }

  /** Gewünschte Neigung: weg vom Nachbarn, sonst zurück über den eigenen Platz. */
  private lean(game: KiteLogic, me: Kite): number {
    const near = game.kites.find(
      (kite) => kite !== me && Math.hypot(kite.x - me.x, kite.y - me.y) < R.tangle.reach * 2,
    );
    if (near && this.rng.next() < this.profile.awareness) return Math.sign(me.x - near.x) * 0.2;
    const { thermal } = game;
    // Aufwind lohnt den Weg, wenn er nicht zu weit weg ist.
    const drawn = thermal && Math.abs(thermal.x - me.x) < 2 + this.profile.judgement * 4;
    const goal = drawn ? thermal.x : me.home;
    return Math.max(-0.24, Math.min(0.24, (goal - me.x) * (drawn ? 0.2 : 0.06)));
  }
}

export const KITE_BOT_ADAPTER = kitBotAdapter(KiteLogic, KiteBot, {
  apply: (game, slot, { stick }) => {
    if (stick) game.steer(slot, stick.x);
  },
});

export const KITE_INTRUDERS = [
  kitIntruder<KiteLogic>('zappler', 'Reißt den Stick hin und her', (game) => {
    return { stick: { x: Math.sin(game.clock.time * 9) > 0 ? 1 : -1, y: 0 } };
  }),
  kitIntruder<KiteLogic>('stoerer', 'Fliegt dem Höchsten in die Leine', (game, slot, normal) => {
    const action = normal.act(game);
    const me = game.kite(slot);
    const top = game.kites.reduce((a, b) => (b.y > a.y ? b : a));
    if (!action?.stick || !me || top === me) return action;
    const x = action.stick.x + Math.sign(top.x - me.x) * 0.25;
    return { stick: { x: Math.max(-1, Math.min(1, x)), y: 0 } };
  }),
];
