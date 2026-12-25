/**
 * Bot für Rasenmäher-Muster: schätzt für jede Richtung, was die Gerade bis zum nächsten Hindernis
 * bringt, und bleibt auf seiner Bahn, solange sie gut ist. Schlechtes Urteil schaut nur auf das
 * nächste Feld; angekündigte Hügel sieht er mit `awareness`.
 */
import { KitBot, kitBotAdapter, kitIntruder, type BotAction } from '@chaos-party/minigame-kit';
import { DIRS, LAWN, MOW_RULES, MowLogic, laneValue, type Mower } from './logic.ts';

export class MowBot extends KitBot<MowLogic> {
  private wish = -1;

  act(game: MowLogic): BotAction | null {
    const me = game.mower(this.slot);
    if (!me || !this.looks()) return null;
    const now = game.clock.time;
    for (const mole of game.moles) this.senses.see(mole.cell, now);
    const from = me.next ?? me.cell;
    const sharp = this.rng.next() < this.profile.judgement;
    const values = DIRS.map((_, dir) => {
      const turn = dir === me.dir ? 0 : 1;
      return this.worth(game, me, from, dir, turn === 0 ? me.streak : 0, sharp) - turn * 0.3;
    });
    // Aussetzer: Der Stick rutscht in irgendeine Richtung.
    const slip = this.rng.next() < this.profile.lapse;
    const best = slip ? this.rng.int(0, 3) : values.indexOf(Math.max(...values));
    if (best !== this.wish) this.decisions++;
    this.wish = best;
    const dir = DIRS[best] ?? DIRS[0];
    return { stick: { x: dir.x, y: dir.z } };
  }

  /** Punkte der Geraden ab `from`, spätere Felder zählen weniger. */
  private worth(
    game: MowLogic,
    me: Mower,
    from: number,
    dir: number,
    streak: number,
    sharp: boolean,
  ): number {
    const step = DIRS[dir] ?? DIRS[0];
    let value = 0;
    let cell = from;
    let run = streak;
    const reach = sharp ? 9 : 2;
    for (let ahead = 1; ahead <= reach; ahead++) {
      const next = LAWN.step(cell, step.x, step.z);
      if (next === null) return ahead === 1 ? -5 : value;
      const mole = game.moles.some(
        (m) => m.cell === next && this.senses.noticed(next, game.clock.time, true),
      );
      if (game.solid(next) || mole) return ahead === 1 ? -8 : value;
      if (
        ahead <= 2 &&
        game.mowers.some((other) => other !== me && (other.next ?? other.cell) === next)
      )
        return ahead === 1 ? -6 : value;
      const tall =
        game.tall(next) || (game.regrowAt[next] ?? 0) < game.clock.time + ahead / MOW_RULES.speed;
      run = tall ? run + 1 : 0;
      value += (tall ? laneValue(run) : 0) * 0.86 ** ahead;
      cell = next;
    }
    return value;
  }
}

export const MOW_BOT_ADAPTER = kitBotAdapter(MowLogic, MowBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.steer(slot, action.stick.x, action.stick.y);
  },
});

export const MOW_INTRUDERS = [
  // Rührt nur wild im Kreis.
  kitIntruder<MowLogic>('kreisel', 'Dauerkurve', (game) => {
    const angle = game.clock.time * 4;
    return { stick: { x: Math.cos(angle), y: Math.sin(angle) } };
  }),
];
