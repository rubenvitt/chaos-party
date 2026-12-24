/**
 * Bot für Pendel-Parade: wartet vor dem nächsten Pendel, bis er glaubt, dass die Kugel lange genug
 * weg ist, und läuft dann durch. Dabei verschätzt er sich um den Taktfehler seines Profils;
 * Aussetzer und schlechtes Urteil laufen zu knapp los. Blinkt ein Pendel, warten Aufmerksame.
 */
import { KitBot, gaussian, kitBotAdapter, kitIntruder } from '@chaos-party/minigame-kit';
import type { BotAction } from '@chaos-party/minigame-kit';
import { PENDEL_RULES as R, PendelLogic, sweeps, type Crosser, type Pendulum } from './logic.ts';

const REACH = R.bobRadius + R.bodyRadius;

export class PendelBot extends KitBot<PendelLogic> {
  private going: Pendulum | null = null;
  private readonly waits = Math.max(2, Math.round((this.profile.reactionMs / 1000) * 14));
  private step = 0;

  act(game: PendelLogic): BotAction | null {
    const me = game.crosser(this.slot);
    if (!me || game.isOut(me)) {
      this.going = null;
      return null;
    }
    const ahead = this.nextPendulum(game, me);
    const run = { stick: { x: me.goal, y: 0 } };
    if (!ahead) return run;
    const gap = (ahead.x - me.x) * me.goal;
    if (gap > REACH + 0.25 || this.going === ahead) return run;
    // Vor dem Pendel stehen bleiben und in Abständen neu schauen.
    if (this.step++ % this.waits !== 0) return { stick: { x: 0, y: 0 } };
    if (!this.clear(ahead, me, gap, game.clock.time)) return { stick: { x: 0, y: 0 } };
    this.going = ahead;
    this.decisions++;
    return run;
  }

  private nextPendulum(game: PendelLogic, me: Crosser): Pendulum | undefined {
    return game.pendulums
      .filter((p) => (p.x - me.x) * me.goal > -REACH * 0.6)
      .sort((a, b) => (a.x - b.x) * me.goal)[0];
  }

  /** Glaubt der Bot, dass die Kugel während des Durchlaufens wegbleibt? */
  private clear(pendulum: Pendulum, me: Crosser, gap: number, now: number): boolean {
    if (this.rng.next() < this.profile.lapse * 0.8) return true;
    const careful = this.rng.next() < this.profile.awareness;
    if (careful && pendulum.next !== null) return false;
    const slip = (gaussian(this.rng) * this.profile.timingSdMs * 2) / 1000;
    const margin = careful ? 0.25 : 0;
    const hold = Math.max(0, pendulum.holdUntil - now);
    for (let t = 0; t <= (gap + REACH) / R.speed; t += 0.04) {
      if (gap - t * R.speed > REACH) continue;
      const phase = pendulum.phase + (Math.max(0, t + slip - hold) * Math.PI * 2) / pendulum.period;
      if (sweeps(phase, me.z, margin)) return false;
    }
    return true;
  }
}

/** Pendel-Parade für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const PENDEL_BOT_ADAPTER = kitBotAdapter(PendelLogic, PendelBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x);
  },
});

/** Störer: rennt ohne zu schauen durch. */
export const PENDEL_INTRUDERS = [
  kitIntruder<PendelLogic>('blind', 'Blindläufer (wartet nie)', (game, slot) => ({
    stick: { x: game.crosser(slot)?.goal ?? 1, y: 0 },
  })),
];
