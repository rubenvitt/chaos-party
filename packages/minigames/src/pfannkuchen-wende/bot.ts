/**
 * Bot für Pfannkuchen-Wende: läuft zur Mitte des Pfannkuchens und stemmt sich gegen die Kippung.
 * Holt die Pfanne aus, legt er seinen Absprung mit dem Taktfehler des Profils fest. Ob es eine
 * Finte ist, sieht er nicht; Unruhige springen zu früh.
 */
import {
  KitBot,
  gaussian,
  isStunned,
  kitBotAdapter,
  kitIntruder,
  stickTo,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { PFANNE_RULES as R, PfannenLogic } from './logic.ts';

export class PfannenBot extends KitBot<PfannenLogic> {
  private planned: { readonly flipAt: number; readonly hopAt: number } | null = null;

  act(game: PfannenLogic): BotAction | null {
    const me = game.cook(this.slot);
    const now = game.clock.time;
    if (!me || isStunned(me, now)) return null;
    const press = this.jumps(game, now) ? { press: ['a'] as const } : {};
    if (!this.looks()) return 'press' in press ? press : null;
    this.decisions++;
    const smart = this.rng.next() < this.profile.judgement;
    const lead = game.phase === 'tilt' && smart ? R.slide * 0.3 : 0;
    const to = { x: game.cake.x - game.tilt.x * lead, z: game.cake.z - game.tilt.z * lead };
    // Schlechtes Urteil bleibt stehen, solange es noch auf dem Pfannkuchen ist.
    const stopAt = smart ? 0.4 : game.cakeRadius * 0.75;
    return { stick: stickTo(me, to, this.profile, this.rng, stopAt), ...press };
  }

  private jumps(game: PfannenLogic, now: number): boolean {
    if (game.phase === 'windup' && this.planned?.flipAt !== game.phaseEnd) {
      let slip = gaussian(this.rng) * (this.profile.timingSdMs / 1000) * 1.2 - 0.04;
      if (this.rng.next() < this.profile.falseStart) slip -= 0.25;
      if (this.rng.next() < this.profile.lapse) slip += 0.5;
      this.planned = { flipAt: game.phaseEnd, hopAt: game.phaseEnd + slip };
    }
    const { planned } = this;
    if (!planned || now < planned.hopAt || now > planned.hopAt + 0.03) return false;
    // Zu spät und schon angetäuscht: Dann springt niemand mehr.
    return now < planned.flipAt + R.lateS;
  }
}

/** Pfannkuchen-Wende für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const PFANNE_BOT_ADAPTER = kitBotAdapter(PfannenLogic, PfannenBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('a')) game.hop(slot);
  },
});

/** Störer: springt mit, läuft aber nie zum Pfannkuchen. */
export const PFANNE_INTRUDERS = [
  kitIntruder<PfannenLogic>('steher', 'Steher (läuft nie)', (game, _slot, normal) => ({
    ...normal.act(game),
    stick: { x: 0, y: 0 },
  })),
];
