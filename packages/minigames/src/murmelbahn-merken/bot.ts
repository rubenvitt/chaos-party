/**
 * Bot für Murmelbahn-Merken: merkt sich beim Zeigen einen Teil der Stellen, rechnet damit den besten
 * Weg zum eigenen Glas aus und drückt je Reihe einmal. Vergessenes zählt für ihn als leer.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  recallChance,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { cell, MURMEL_RULES as R, MurmelLogic, type Side } from './logic.ts';

export class MurmelBot extends KitBot<MurmelLogic> {
  private round = -1;
  private row = -1;
  private readonly known = new Map<number, number>();
  private glass: number | null = null;
  private pressAt = 0;

  act(game: MurmelLogic): BotAction | null {
    const { profile, rng } = this;
    const { phase, round } = game.rounds;
    const now = game.clock.time;
    if (phase === 'zeigen' && this.round !== round) this.look(game, round);
    const me = game.marble(this.slot);
    if (phase !== 'fragen' || !me || game.row >= R.rows) return null;
    if (this.row !== game.row) {
      this.row = game.row;
      const wait = profile.reactionMs * 0.8 + gaussian(rng) * profile.timingSdMs;
      this.pressAt = now + Math.max(80, wait) / 1000;
      this.decisions++;
      if (rng.next() < profile.lapse) this.pressAt = Infinity;
    }
    if (now < this.pressAt) return null;
    this.pressAt = Infinity;
    const side = this.best(me.x, game.row).side;
    return { press: [side < 0 ? 'a' : 'b'] };
  }

  private look(game: MurmelLogic, round: number): void {
    this.round = round;
    this.row = -1;
    this.known.clear();
    const chance = recallChance(this.profile, 5);
    for (const [key, fixture] of game.fixtures) {
      if (this.rng.next() < chance) this.known.set(key, R.points[fixture]);
    }
    const own = [...game.glasses].find(([, slot]) => slot === this.slot);
    this.glass = own && this.rng.next() < chance + 0.15 ? own[0] : null;
  }

  /** Bester bekannter Ertrag ab dieser Stelle und die Richtung dorthin. */
  private best(x: number, row: number): { value: number; side: Side } {
    if (row >= R.rows) return { value: x === this.glass ? R.points.glas : 0, side: 1 };
    let best: { value: number; side: Side } = { value: -Infinity, side: 1 };
    for (const side of [-1, 1] as const) {
      const to = x + side;
      if (Math.abs(to) > R.edge) continue;
      const value = (this.known.get(cell(row + 1, to)) ?? 0) + this.best(to, row + 1).value;
      if (value > best.value) best = { value, side };
    }
    return best;
  }
}

/** Murmelbahn-Merken für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const MURMEL_BOT_ADAPTER = kitBotAdapter(MurmelLogic, MurmelBot, {
  apply: (game, slot, { press }) => {
    if (press?.includes('a')) game.steer(slot, -1);
    if (press?.includes('b')) game.steer(slot, 1);
  },
});

export const MURMEL_INTRUDERS = [
  kitIntruder<MurmelLogic>('links', 'Drückt immer nur links', () => ({ press: ['a'] })),
];
