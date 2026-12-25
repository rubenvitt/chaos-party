/**
 * Bot für Wendefliesen: bewertet lose Fliesen nach dem, was sie bringen (Reihe voll machen, fremde
 * Reihe stören, einfach drehen), geteilt durch den Weg. Schlechtes Urteil sieht nur, ob eine Fliese
 * schon ihm gehört.
 */
import { KitBot, kitBotAdapter, kitIntruder, type BotAction } from '@chaos-party/minigame-kit';
import { FLIESEN, FLIESEN_RULES, FliesenLogic, HOPS, type Hopper } from './logic.ts';

export class FliesenBot extends KitBot<FliesenLogic> {
  private target = -1;

  act(game: FliesenLogic): BotAction | null {
    const me = game.hopper(this.slot);
    if (!me || !this.looks()) return null;
    // Mitten im Sprung gibt es nichts zu entscheiden.
    if (me.landAt - game.clock.time > 0.3) return null;
    if (this.rng.next() < this.profile.lapse) {
      const dir = this.rng.pick(HOPS);
      return { stick: { x: dir.x, y: dir.z } };
    }
    const route = this.best(
      game,
      me.cell,
      new Map(),
      this.rng.next() < this.profile.judgement ? 3 : 1,
    );
    if (route.value > 0.5 && route.dir !== null) {
      this.target = me.cell;
      const dir = HOPS[route.dir] ?? HOPS[0];
      return { stick: { x: dir.x, y: dir.z } };
    }
    const settled = game.floor.at(this.target) === this.slot || game.locked[this.target] !== false;
    if (settled || me.cell === this.target || this.rng.next() < 0.3) {
      this.target = this.choose(game, me);
      this.decisions++;
    }
    return { stick: this.toward(game, me) };
  }

  /** Beste Folge aus bis zu `depth` Sprüngen (spätere zählen weniger); `flips` = unterwegs gedreht. */
  private best(
    game: FliesenLogic,
    cell: number,
    flips: ReadonlyMap<number, boolean>,
    depth: number,
  ): { value: number; dir: number | null } {
    let result: { value: number; dir: number | null } = { value: 0, dir: null };
    for (const [dir, { x, z }] of HOPS.entries()) {
      const next = FLIESEN.step(cell, x, z);
      if (
        next === null ||
        game.hoppers.some((other) => other.slot !== this.slot && other.cell === next)
      )
        continue;
      const mine = (c: number) => flips.get(c) ?? game.floor.at(c) === this.slot;
      let value = this.rng.next() * 0.2;
      if (!game.locked[next]) {
        value += mine(next) ? -1 : game.floor.at(next) === 0 ? 1 : 1.6;
        if (!mine(next)) {
          for (const line of game.lines(next)) {
            const held = line.filter((c) => c === next || mine(c)).length;
            value += held === 3 ? 5 : 0;
          }
        }
      }
      if (depth > 1) {
        const after = game.locked[next] ? flips : new Map(flips).set(next, !mine(next));
        value += 0.85 * this.best(game, next, after, depth - 1).value;
      }
      if (value > result.value) result = { value, dir };
    }
    return result;
  }

  private toward(game: FliesenLogic, me: Hopper): { x: number; y: number } {
    const { cols } = FLIESEN_RULES;
    const dx = (this.target % cols) - (me.cell % cols);
    const dz = Math.floor(this.target / cols) - Math.floor(me.cell / cols);
    const blocked = (x: number, z: number) => {
      const next = FLIESEN.step(me.cell, x, z);
      return next === null || game.hoppers.some((other) => other !== me && other.cell === next);
    };
    const alongX = { x: Math.sign(dx), y: 0 };
    const alongZ = { x: 0, y: Math.sign(dz) };
    if (dx === 0 && dz === 0) return { x: 0, y: 0 };
    /** Eigene lose Fliesen klappten beim Drüberhüpfen wieder weg. */
    const spoils = ({ x, y }: { x: number; y: number }) => {
      const next = FLIESEN.step(me.cell, x, y);
      return next !== null && game.floor.at(next) === this.slot && !game.locked[next];
    };
    const steps = Math.abs(dx) >= Math.abs(dz) ? [alongX, alongZ] : [alongZ, alongX];
    const careful = this.rng.next() < this.profile.judgement && spoils(steps[0] ?? alongX);
    const [major = alongX, minor = alongZ] = careful ? steps.reverse() : steps;
    if ((major.x !== 0 || major.y !== 0) && !blocked(major.x, major.y)) return major;
    if ((minor.x !== 0 || minor.y !== 0) && !blocked(minor.x, minor.y)) return minor;
    // Jemand steht im Weg: seitlich vorbei.
    return this.rng.next() < 0.5 ? { x: major.y, y: major.x } : { x: -major.y, y: -major.x };
  }

  private choose(game: FliesenLogic, me: Hopper): number {
    const { cols } = FLIESEN_RULES;
    const sharp = this.rng.next() < this.profile.judgement;
    let best = me.cell;
    let bestValue = -1;
    for (let cell = 0; cell < FLIESEN.size; cell++) {
      const owner = game.floor.at(cell);
      if (game.locked[cell] || owner === this.slot || cell === me.cell) continue;
      const hops =
        Math.abs((cell % cols) - (me.cell % cols)) +
        Math.abs(Math.floor(cell / cols) - Math.floor(me.cell / cols));
      const value = ((sharp ? this.gain(game, cell) : 1) + this.rng.next() * 0.4) / (hops + 0.6);
      if (value > bestValue) [best, bestValue] = [cell, value];
    }
    return best;
  }

  /** Wert einer Fliese: selbst, plus eigene Reihen, plus gestörte Reihen. */
  private gain(game: FliesenLogic, cell: number): number {
    const owner = game.floor.at(cell);
    let value = owner === 0 ? 1 : 1.5;
    for (const line of game.lines(cell)) {
      const others = line.filter((c) => c !== cell).map((c) => game.floor.at(c));
      const mine = others.filter((held) => held === this.slot).length;
      if (mine === 2) value += 3;
      else if (mine === 1 && others.includes(0)) value += 0.5;
      const [a, b] = others;
      if (a !== 0 && a === b && a !== this.slot) value += 1.5;
    }
    return value;
  }
}

export const FLIESEN_BOT_ADAPTER = kitBotAdapter(FliesenLogic, FliesenBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.steer(slot, action.stick.x, action.stick.y);
  },
});

export const FLIESEN_INTRUDERS = [
  // Hüpft nur Reihen ab: rechts, bis es nicht mehr geht, dann eine Reihe weiter.
  kitIntruder<FliesenLogic>('zeilen', 'Zeile für Zeile', (game) => {
    const t = game.clock.time % 9;
    const row = Math.floor(t / 4.5) * 2;
    if (t % 4.5 > 4.1) return { stick: { x: 0, y: 1 } };
    return { stick: { x: row === 0 ? 1 : -1, y: 0 } };
  }),
];
