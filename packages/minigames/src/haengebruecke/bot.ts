/**
 * Bot der Hängebrücke: spürt den Schwung und lehnt sich beim nächsten Durchgang dagegen, mit dem
 * Zeitfehler seines Profils. Schwächere verwechseln die Seite.
 */
import {
  kitBotAdapter,
  kitIntruder,
  pressTime,
  TimedBot,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { against, BridgeLogic, type Lean } from './logic.ts';

export class BridgeBot extends TimedBot<BridgeLogic> {
  private passed = -1;

  act(game: BridgeLogic): BotAction | null {
    this.settle(0.5, 0.2);
    const { profile, rng } = this;
    const { count, nextAt } = game.beat;
    if (count + 1 > this.passed) {
      this.passed = count + 1;
      // Aussetzer: Wer nicht aufpasst, lässt einen Durchgang aus.
      if (rng.next() > profile.lapse + (1 - profile.awareness) * 0.3) {
        const right = against(count + 1);
        const mixUp = rng.next() < (1 - profile.judgement) * 0.12;
        const lean: Lean = mixUp ? (right === 'a' ? 'b' : 'a') : right;
        this.plan(pressTime(nextAt, profile, rng), { press: [lean] });
      }
    }
    return this.due(game.clock.time);
  }
}

export const BRIDGE_BOT_ADAPTER = kitBotAdapter(BridgeLogic, BridgeBot, {
  apply: (game, slot, action) => {
    for (const button of action.press ?? []) game.press(slot, button);
  },
});

/** Schaukelt sie erst auf und bremst nur, wenn es richtig wild ist. */
export const BRIDGE_INTRUDERS = [
  kitIntruder<BridgeLogic>('schaukler', 'Schaukelt absichtlich', (game, _slot, normal) => {
    const action = normal.act(game);
    const [lean] = action?.press ?? [];
    if (!lean || game.swing > 0.6) return action;
    return { press: [lean === 'a' ? 'b' : 'a'] };
  }),
];
