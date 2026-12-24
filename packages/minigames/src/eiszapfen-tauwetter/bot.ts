/**
 * Bot für Eiszapfen-Tauwetter: sucht Feld für Feld den kürzesten Weg (Breitensuche um steckende
 * Zapfen) zum besten Kristall. Steht er unter einem bemerkten Schatten, geht es zuerst auf das
 * nächste sichere Feld. Schlechtes Urteil übersieht, dass der Weg unter Schatten durchführt.
 */
import {
  KitBot,
  isStunned,
  kitBotAdapter,
  kitIntruder,
  stickTo,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { HoehleLogic, cellAt, cellCenter, neighbours } from './logic.ts';

export class HoehleBot extends KitBot<HoehleLogic> {
  act(game: HoehleLogic): BotAction | null {
    const me = game.caver(this.slot);
    const now = game.clock.time;
    if (!me || me.hearts <= 0 || isStunned(me, now) || !this.looks()) return null;
    const shadows = new Set<number>();
    for (const hazard of game.falling.hazards) {
      this.senses.see(hazard.id, hazard.warnAt);
      this.senses.see(-hazard.id, hazard.warnAt + 0.45);
      const seen = this.senses.noticed(hazard.id, now, true);
      if (seen || this.senses.noticed(-hazard.id, now)) shadows.add(game.cellOf(hazard));
    }
    if (this.rng.next() < this.profile.lapse) return null;
    const good = this.rng.next() < this.profile.judgement;
    const own = cellAt(me);
    const paths = search(game, own, good && !shadows.has(own) ? shadows : new Set());
    const safe = (index: number) => !shadows.has(index);
    this.decisions++;
    let goal: number | undefined;
    if (shadows.has(own)) {
      goal = [...paths.keys()].find(safe);
    } else {
      const seen = game.crystals.filter((crystal) => {
        this.senses.see(100_000 + crystal.index + Math.round(crystal.bornAt * 60) * 100, now);
        return paths.has(crystal.index) && safe(crystal.index);
      });
      const steps = (index: number) => route(paths, index).length;
      goal = seen.sort((a, b) => steps(a.index) - steps(b.index))[0]?.index;
      // Ohne Kristall dorthin, wo ringsum am meisten frei ist.
      goal ??= [...paths.keys()].filter(safe).sort((a, b) => room(game, b) - room(game, a))[0];
    }
    if (goal === undefined) return { stick: { x: 0, y: 0 } };
    const next = route(paths, goal)[0] ?? goal;
    return { stick: stickTo(me, cellCenter(next), this.profile, this.rng, 0.15) };
  }
}

/** Freie Nachbarfelder (Fluchtwege). */
function room(game: HoehleLogic, index: number): number {
  return neighbours(index).filter((i) => !game.isBlocked(i)).length;
}

/** Breitensuche: erreichbares Feld → Vorgänger, in Reihenfolge der Entfernung. */
function search(game: HoehleLogic, from: number, avoid: ReadonlySet<number>) {
  const paths = new Map<number, number | null>([[from, null]]);
  for (const index of paths.keys()) {
    for (const next of neighbours(index)) {
      if (!paths.has(next) && !game.isBlocked(next) && !avoid.has(next)) paths.set(next, index);
    }
  }
  return paths;
}

/** Felder vom Start (ohne ihn) bis `to`. */
function route(paths: ReadonlyMap<number, number | null>, to: number): number[] {
  const steps: number[] = [];
  for (let at: number | null = to; at !== null; at = paths.get(at) ?? null) steps.unshift(at);
  return steps.slice(1);
}

/** Eiszapfen-Tauwetter für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const HOEHLE_BOT_ADAPTER = kitBotAdapter(HoehleLogic, HoehleBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
  },
});

/** Störer: bleibt stehen und hofft. */
export const HOEHLE_INTRUDERS = [
  kitIntruder<HoehleLogic>('still', 'Stillsteher', () => ({ stick: { x: 0, y: 0 } })),
];
