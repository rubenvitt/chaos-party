/**
 * Bot von Ballon am Seil: holt sich den eigenen Stern, zieht einen Ausreißer zur Mitte zurück und
 * lässt rechtzeitig los, bevor das Seil durchrutscht. Schwächere lassen zu spät los.
 */
import {
  distance,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  polar,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { ROPE_RULES as R, RopeLogic, type Rope, type Star } from './logic.ts';

export class RopeBot extends KitBot<RopeLogic> {
  private limit = 0.2;

  act(game: RopeLogic): BotAction | null {
    for (const { id } of game.stars) this.senses.see(id, game.clock.time);
    if (!this.looks()) return null;
    const rope = game.rope(this.slot);
    if (!rope) return null;
    const mine = this.mine(game);
    // Weniger Geübte ruhen länger aus, als sie müssten.
    const fresh = 0.9 - this.profile.judgement * (mine ? 0.75 : 0.45);
    const enough = rope.grip > (rope.holding ? this.limit : fresh);
    const wants = enough && this.wants(game, rope, mine);
    if (wants === rope.holding) return null;
    this.decisions++;
    // Wie weit man den Griff ausreizt, schätzt man jedes Mal neu.
    if (wants) this.limit = 0.12 + (this.rng.next() - 0.6) * 0.5 * (1 - this.profile.judgement);
    return wants ? { hold: ['a'] } : { release: ['a'] };
  }

  private mine(game: RopeLogic): Star | undefined {
    const now = game.clock.time;
    return game.stars.find(({ id, slot }) => slot === this.slot && this.senses.noticed(id, now));
  }

  private wants(game: RopeLogic, rope: Rope, mine: Star | undefined): boolean {
    const { profile, rng } = this;
    const { balloon } = game;
    if (rng.next() < profile.lapse) return !rope.holding;
    const dir = polar(rope.angle, 1);
    // Wo der Ballon gleich ist. Wer das beim Zeichen überschätzt, lässt zu früh los.
    const soon = (s: number) => ({ x: balloon.x + balloon.vx * s, z: balloon.z + balloon.vz * s });
    if (mine) {
      const next = soon(1.4 * (1 - profile.judgement) ** 2);
      return distance(next, mine) > R.starR * 0.6 && next.x * dir.x + next.z * dir.z < R.starAt;
    }
    // Zur Mitte bremst man lieber zu früh, sonst schwingt er drüben wieder hinaus.
    const next = soon(0.3);
    const side = next.x * dir.x + next.z * dir.z;
    return Math.hypot(next.x, next.z) > R.ring * 0.9 && side < -0.5;
  }
}

export const ROPE_BOT_ADAPTER = kitBotAdapter(RopeLogic, RopeBot, {
  apply: (game, slot, action) => {
    if (action.hold?.includes('a')) game.hold(slot, true);
    if (action.release?.includes('a')) game.hold(slot, false);
    if (!action.press?.includes('a')) return;
    game.hold(slot, true);
    game.hold(slot, false);
  },
});

/** Zieht immer zu sich, sobald der Griff es hergibt. */
export const ROPE_INTRUDERS = [
  kitIntruder<RopeLogic>('zerrer', 'Zieht immer zu sich', (game, slot) => {
    const rope = game.rope(slot);
    if (!rope) return null;
    if (rope.holding && rope.grip < 0.1) return { release: ['a'] };
    return !rope.holding && rope.grip > 0.7 ? { hold: ['a'] } : null;
  }),
];
