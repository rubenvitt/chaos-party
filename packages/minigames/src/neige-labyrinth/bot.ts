/**
 * Bot für das Neige-Labyrinth: sucht den Weg Kachel für Kachel, neigt das Brett zur nächsten und
 * bremst rechtzeitig. Offene Löcher umrollt er, wenn er sie auf dem Schirm hat.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
  type Point,
} from '@chaos-party/minigame-kit';
import { cellAt, cellOf, NEIGE_RULES as R, NeigeLogic, type Marble } from './logic.ts';

/** Weg über offene Durchgänge (Breitensuche), ohne Start. */
export function route(open: NeigeLogic['open'], from: number, to: number): number[] {
  const came = new Map([[from, from]]);
  const queue = [from];
  for (const cell of queue) {
    if (cell === to) break;
    for (const next of open[cell] ?? []) {
      if (came.has(next)) continue;
      came.set(next, cell);
      queue.push(next);
    }
  }
  const way: number[] = [];
  for (let cell = to; cell !== from; cell = came.get(cell) ?? from) way.unshift(cell);
  return way;
}

export class NeigeBot extends KitBot<NeigeLogic> {
  private focus = 0;

  act(game: NeigeLogic): BotAction | null {
    const board = game.tiltBoard(this.slot);
    if (!board || !this.looks()) return null;
    const { profile, rng } = this;
    const goal = game.goalCell(board);
    const live = board.marbles.filter(({ backAt }) => backAt === 0);
    const length = (ball: Marble) => route(game.open, cellOf(ball), goal).length;
    const best = [...live].sort((a, b) => length(a) - length(b))[0];
    if (!best) return { stick: { x: 0, y: 0 } };
    // Die nähere Kugel führt er, wechselt aber nicht dauernd.
    const kept = live.find(({ id }) => id === this.focus) ?? best;
    const chosen = length(best) + 2 < length(kept) ? best : kept;
    this.focus = chosen.id;
    this.decisions++;
    const way = route(game.open, cellOf(chosen), goal);
    const here = cellOf(chosen);
    const next = this.skirt(game, cellAt(way[0] ?? goal), way[0] ?? goal);
    // Gerade Strecken rollt er durch, vor Ecken bremst er.
    const straight = way[1] !== undefined && way[1] - (way[0] ?? 0) === (way[0] ?? 0) - here;
    const speed = straight ? 2 : 1.35;
    const [dx, dz] = [next.x - chosen.x, next.z - chosen.z];
    const gap = Math.hypot(dx, dz) || 1e-6;
    const want = Math.min(speed, gap * 2.4) * (0.75 + profile.judgement * 0.35);
    const lag = profile.reactionMs / 1000;
    const noise = () => gaussian(rng) * profile.aimNoise * 1.6;
    const x = ((dx / gap) * want - chosen.vx) * (1.1 - lag * 0.6) + noise();
    const y = ((dz / gap) * want - chosen.vz) * (1.1 - lag * 0.6) + noise();
    return { stick: { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)) } };
  }

  /** Ziel in der Kachel von einem offenen Loch wegschieben. */
  private skirt(game: NeigeLogic, at: Point, cell: number): Point {
    const hole = game.holes.find(
      ({ opensAt, x, z }) => cellOf({ x, z }) === cell && game.clock.time > opensAt - R.holeWarnS,
    );
    if (!hole || this.rng.next() > this.profile.awareness) return at;
    return { x: at.x - Math.sign(hole.x - at.x) * 0.16, z: at.z - Math.sign(hole.z - at.z) * 0.16 };
  }
}

/** Neige-Labyrinth für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const NEIGE_BOT_ADAPTER = kitBotAdapter(NeigeLogic, NeigeBot, {
  apply: (game, slot, { stick }) => {
    if (stick) game.setStick(slot, stick.x, stick.y);
  },
});

export const NEIGE_INTRUDERS = [
  kitIntruder<NeigeLogic>('luftlinie', 'Neigt immer direkt zum Ziel', (game, slot) => {
    const board = game.tiltBoard(slot);
    const ball = board?.marbles[0];
    if (!board || !ball) return null;
    const goal = cellAt(game.goalCell(board));
    const angle = Math.atan2(goal.z - ball.z, goal.x - ball.x);
    return { stick: { x: Math.cos(angle), y: Math.sin(angle) } };
  }),
  kitIntruder<NeigeLogic>('kreisel', 'Rührt nur im Kreis', (game) => {
    const angle = game.clock.time * 2.2;
    return { stick: { x: Math.cos(angle), y: Math.sin(angle) } };
  }),
];
