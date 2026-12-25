/**
 * Bot des Raketenstarts: plant den Druck mit einem Sicherheitsabstand vor der Zündung. Wie viel er
 * braucht, weiß er ungefähr aus dem eigenen Zeitfehler; Schwächere wagen zu viel oder zu wenig.
 */
import {
  kitBotAdapter,
  kitIntruder,
  pressTime,
  TimedBot,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { LaunchLogic, type Lever } from './logic.ts';

export class LaunchBot extends TimedBot<LaunchLogic> {
  private zero = -1;

  act(game: LaunchLogic): BotAction | null {
    const { profile, rng } = this;
    const me = game.pilot(this.slot);
    if (me && game.zeroAt !== this.zero && game.count !== null) {
      this.zero = game.zeroAt;
      if (rng.next() > profile.lapse) {
        const sd = profile.timingSdMs / 1000;
        const margin = sd * (0.6 + rng.next() * 1.6) + (1 - profile.judgement) * 0.12;
        const mixUp = rng.next() < (1 - profile.awareness) * 0.2;
        const other: Lever = me.lever === 'a' ? 'b' : 'a';
        const at = pressTime(game.zeroAt - margin, profile, rng);
        this.plan(at, { press: [mixUp ? other : me.lever] });
      }
    }
    return this.due(game.clock.time);
  }
}

export const LAUNCH_BOT_ADAPTER = kitBotAdapter(LaunchLogic, LaunchBot, {
  apply: (game, slot, action) => {
    for (const button of action.press ?? []) game.press(slot, button);
  },
});

const pulls = (at: number) => (game: LaunchLogic, slot: Parameters<LaunchLogic['pilot']>[0]) => {
  const me = game.pilot(slot);
  // Auch Zocker treffen nicht aufs Zehntel: je Start um bis zu ±80 ms daneben.
  const shake = ((((game.launches * 7 + slot * 3) % 9) - 4) / 4) * 0.08;
  if (me?.state !== 'wartet' || game.clock.time < game.zeroAt + at + shake) return null;
  return { press: [me.lever] };
};

export const LAUNCH_INTRUDERS = [
  kitIntruder<LaunchLogic>('hasenfuss', 'Zieht sofort', pulls(-9)),
  kitIntruder<LaunchLogic>('zocker', 'Zieht genau auf null', pulls(0.05)),
];
