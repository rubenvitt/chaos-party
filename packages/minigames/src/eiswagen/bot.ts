/**
 * Bot für Eiswagen: liest die Karte Bild für Bild, wählt den Kübel und löffelt. Könner geben kurz
 * vor der Sonne ab, was schon steht; Neulinge löffeln stur weiter, während es tropft.
 */
import {
  KitBot,
  kitBotAdapter,
  kitIntruder,
  reactionSample,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { EIS_RULES as R, EisLogic, type Wagon } from './logic.ts';

const STICK = [-1, 0, 1] as const;

export class EisBot extends KitBot<EisLogic> {
  private step = '';
  private actAt = 0;
  private aim = 1;
  private weather = '';
  private hurry = false;

  act(game: EisLogic): BotAction | null {
    const { profile, rng } = this;
    const me = game.wagon(this.slot);
    if (!me) return null;
    const now = game.clock.time;
    const sky = `${game.turnAt} ${game.brightening}`;
    if (sky !== this.weather) {
      this.weather = sky;
      this.hurry = (game.sunny || game.brightening) && rng.next() < profile.judgement;
    }
    const step = `${me.desk.turn} ${me.scoopedAt}`;
    if (step !== this.step) {
      this.step = step;
      // Die erste Kugel braucht einen Blick auf die Karte, danach liest man schon voraus.
      const look = reactionSample(rng, profile.reactionMs) / 1000;
      const seen = me.cone.length === 0 ? me.arrivedAt : now;
      this.actAt = Math.max(seen, now) + look * (me.cone.length === 0 ? 1 : 0.7);
      const want = me.desk.open[0] ?? 1;
      const slip = rng.next() < (1 - profile.judgement) * 0.22;
      this.aim = slip ? Math.floor(rng.next() * R.flavors) : want;
    }
    const stick = { x: STICK[this.aim] ?? 0, y: 0 };
    if (now < this.actAt || now < me.readyAt - R.graceS * 0.6) return { stick };
    if (this.gives(game, me)) return { stick, press: ['b'] };
    if (me.pick !== this.aim) return { stick };
    this.decisions++;
    return { stick, press: ['a'] };
  }

  private gives(game: EisLogic, me: Wagon): boolean {
    const { cone, desk } = me;
    if (cone.length === 0) return false;
    if (cone.length === desk.wants.length) return true;
    const missing = (desk.wants.length - cone.length) * (R.scoopS + 0.15);
    const melted = Math.min(...cone.map(({ ice }) => ice)) - R.fresh;
    if (!game.clock.fitsBeforeEnd(0.6)) return true;
    // Reicht das Eis noch, bis die Bestellung voll ist? Sonst lieber gleich weg damit.
    return this.hurry && game.sunny && melted < missing * R.sun;
  }
}

export const EIS_BOT_ADAPTER = kitBotAdapter(EisLogic, EisBot, {
  apply: (game, slot, { press, stick }) => {
    if (stick) game.point(slot, stick.x);
    for (const button of press ?? []) game.press(slot, button);
  },
});

export const EIS_INTRUDERS = [
  kitIntruder<EisLogic>('einzeln', 'Gibt jede Kugel einzeln ab', (game, slot, normal) => {
    const action = normal.act(game);
    return (game.wagon(slot)?.cone.length ?? 0) > 0 ? { ...action, press: ['b'] } : action;
  }),
];
