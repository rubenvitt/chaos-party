/**
 * Bot für Popcorn-Topf: schaut auf das Korn, das als Nächstes ankommt, und stellt den Korb danach.
 * Kohle übersieht er je nach Aufmerksamkeit, und sein Zeitgefühl schließt mal zu früh oder zu spät.
 */
import {
  KitBot,
  gaussian,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { PopcornLogic, type Kernel } from './logic.ts';

export class PopcornBot extends KitBot<PopcornLogic> {
  private readonly judged = new Map<number, { readonly at: number; readonly open: boolean }>();
  private holding = false;

  act(game: PopcornLogic): BotAction | null {
    const now = game.clock.time;
    for (const kernel of game.incoming(this.slot)) {
      if (!this.judged.has(kernel.id)) this.judged.set(kernel.id, this.judge(kernel));
    }
    // Das jüngste Urteil, dessen Zeit gekommen ist, bestimmt den Korb.
    let wanted = this.holding;
    let latest = -Infinity;
    for (const { at, open } of this.judged.values()) {
      if (at > now || at < latest) continue;
      latest = at;
      wanted = open;
    }
    if (wanted === this.holding) return null;
    this.holding = wanted;
    this.decisions++;
    return wanted ? { hold: ['a'] } : { release: ['a'] };
  }

  /** Den Korb kurz vor der Landung richtig stellen, mit Zeitfehler. */
  private judge(kernel: Kernel): { at: number; open: boolean } {
    const { profile, rng } = this;
    const at = kernel.landAt - 0.17 + (gaussian(rng) * profile.timingSdMs) / 1000;
    const burnt = kernel.kind === 'kohle';
    const seen = rng.next() < 0.55 + profile.awareness * 0.45;
    const shy = rng.next() < profile.lapse;
    return { at, open: burnt ? !seen : !shy };
  }
}

/** Popcorn-Topf für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const POPCORN_BOT_ADAPTER = kitBotAdapter(PopcornLogic, PopcornBot, {
  apply: (game, slot, action) => {
    if (action.press?.includes('a') || action.hold?.includes('a')) game.open(slot);
    if (action.press?.includes('a') || action.release?.includes('a')) game.close(slot);
  },
});

/** Störer: hält den Korb immer offen; schließt nach jedem Korn. */
export const POPCORN_INTRUDERS = [
  kitIntruder<PopcornLogic>('offen', 'Immer offen', (game, slot) =>
    game.basket(slot)?.held ? null : { hold: ['a'] },
  ),
  kitIntruder<PopcornLogic>('angsthase', 'Angsthase (sichert sofort)', (game, slot, normal) => {
    if ((game.basket(slot)?.loose ?? 0) === 0) return normal.act(game);
    return { release: ['a'] };
  }),
];
