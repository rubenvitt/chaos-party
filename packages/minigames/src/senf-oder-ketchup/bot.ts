/**
 * Bot für Senf oder Ketchup: liest das Fähnchen und zieht die Verzögerung der Tube ab. Wie gut er
 * sie schätzt, hängt am Können: Neulinge rechnen noch mit der freien Tube, wenn sie längst stockt.
 */
import {
  TimedBot,
  gaussian,
  kitBotAdapter,
  kitIntruder,
  pressTime,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { SENF_RULES as R, SenfLogic, type Sauce } from './logic.ts';

const BUTTONS = ['a', 'b'] as const;

export class SenfBot extends TimedBot<SenfLogic> {
  private next = 0;

  act(game: SenfLogic): BotAction | null {
    const now = game.clock.time;
    const ready = this.due(now);
    if (ready) return ready;
    const me = game.stand(this.slot);
    const sausage = game.sausages[this.next];
    if (!me || !sausage || !this.idle || sausage.at - now > 1.35) return null;
    this.next++;
    const { profile, rng } = this;
    if (rng.next() < 0.05 + profile.lapse) return null;
    const slip = rng.next() < (1 - profile.judgement) * 0.1;
    const sauce = (slip ? 1 - sausage.sauce : sausage.sauce) as Sauce;
    const delay = me.delay[sauce];
    // Der Zuwachs wird unterschätzt, umso mehr, je voller die Tube ist.
    const known = delay + gaussian(rng) * (delay - R.delay) * (1 - profile.judgement) * 0.16;
    this.plan(pressTime(sausage.at - known, profile, rng), { press: [BUTTONS[sauce]] });
    return null;
  }
}

export const SENF_BOT_ADAPTER = kitBotAdapter(SenfLogic, SenfBot, {
  apply: (game, slot, { press }) => {
    if (press?.includes('a')) game.press(slot, 0);
    if (press?.includes('b')) game.press(slot, 1);
  },
});

export const SENF_INTRUDERS = [
  kitIntruder<SenfLogic>('senffan', 'Drückt nur Senf', (game, _slot, normal) => {
    const action = normal.act(game);
    return action?.press ? { press: ['a'] } : action;
  }),
];
