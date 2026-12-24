/**
 * Bot für Schaumschläger: kurbelt bis kurz unter seine Wunschhöhe und hält sie dann mit ruhigen
 * Kreisen. Schwächere schätzen die Höhe gröber und schauen seltener hin.
 */
import {
  BotThumb,
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { SCHAUM_RULES as R, SchaumLogic } from './logic.ts';

export class SchaumBot extends KitBot<SchaumLogic> {
  private readonly thumb = new BotThumb(this.profile, this.rng);
  private visit = -1;
  private goal = 80;
  private pace = 0;

  act(game: SchaumLogic): BotAction | null {
    const { profile, rng } = this;
    const me = game.bowl(this.slot);
    if (!me) return null;
    if (this.visit !== game.visits) {
      this.visit = game.visits;
      this.goal = 89 + gaussian(rng) * (2 + (1 - profile.judgement) * 14);
      this.decisions++;
    }
    if (this.looks()) {
      const hold = (R.sink + this.goal * R.sinkShare) / R.risePerTurn;
      // Der Besen läuft nach: den Schwung mitrechnen.
      const soon = me.height + (me.whisk - hold) * R.risePerTurn * R.inertiaS * profile.judgement;
      const missing = this.goal - soon;
      const top = 1.9 - profile.reactionMs / 2000;
      this.pace = Math.max(0, Math.min(top, hold + missing * 0.07));
    }
    return this.thumb.crank(this.pace);
  }
}

/** Schaumschläger für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const SCHAUM_BOT_ADAPTER = kitBotAdapter(SchaumLogic, SchaumBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.turn(slot, action.stick.x, action.stick.y);
  },
});

/** Störer: kurbelt ohne Pause; kurbelt gemütlich und kippt nie. */
const steady = (id: string, label: string, speed: number) =>
  kitIntruder<SchaumLogic>(id, label, (game) => {
    const angle = game.clock.time * speed * Math.PI * 2;
    return { stick: { x: Math.sin(angle), y: Math.cos(angle) } };
  });
export const SCHAUM_INTRUDERS = [
  steady('vollgas', 'Kurbelt so schnell es geht', 3),
  steady('gemuetlich', 'Kurbelt gemütlich weiter', 0.6),
];
