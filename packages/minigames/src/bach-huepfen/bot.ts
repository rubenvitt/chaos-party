/**
 * Bot für Bach-Hüpfen: sucht den kürzesten Weg über die Steine, die er sieht, und springt nach
 * kurzer Bedenkzeit. Schwache Bots zielen daneben oder trödeln auf Schildkröten.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  reactionSample,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { BACH_RULES, BachLogic, same, type Cell, type Hopper } from './logic.ts';

const STEPS = [-1, 0, 1].flatMap((col) => [-1, 0, 1].map((row) => ({ col, row })));

/** Sprünge von jedem Feld bis zum Ufer; Schildkröten zählen etwas mehr. */
function costs(game: BachLogic, goal: number): Map<string, number> {
  const { cols, rows } = BACH_RULES;
  const cost = new Map<string, number>();
  let edge: Cell[] = Array.from({ length: cols }, (_, col) => ({ col, row: goal }));
  for (const cell of edge) cost.set(key(cell), 0);
  while (edge.length > 0) {
    const next: Cell[] = [];
    for (const at of edge) {
      for (const step of STEPS) {
        const to = { col: at.col + step.col, row: at.row + step.row };
        if (to.row < 0 || to.row > rows) continue;
        const stone = game.stoneAt(to);
        if (stone === null) continue;
        const total = (cost.get(key(at)) ?? 0) + (stone !== 'bank' && stone.turtle ? 1.3 : 1);
        if (total >= (cost.get(key(to)) ?? Infinity) - 1e-6) continue;
        cost.set(key(to), total);
        next.push(to);
      }
    }
    edge = next;
  }
  return cost;
}

const key = ({ col, row }: Cell) => `${col}/${row}`;

export class BachBot extends KitBot<BachLogic> {
  private readyAt = -1;

  act(game: BachLogic): BotAction | null {
    const { profile, rng } = this;
    const me = game.hopper(this.slot);
    const now = game.clock.time;
    // Schon im Flug sucht er den nächsten Stein aus.
    if (!me || now < me.swimUntil) {
      this.readyAt = -1;
      return null;
    }
    if (this.readyAt < 0) {
      const pause = rng.next() < profile.lapse ? 0.65 : 0.38;
      this.readyAt = now + pause + reactionSample(rng, profile.reactionMs) / 4000;
    }
    if (now < this.readyAt || (me.hopping && now < me.landAt - 0.15)) return null;
    const to = this.choose(game, me);
    this.readyAt = -1;
    if (!to) return null;
    this.decisions++;
    const slip = gaussian(rng) * (0.12 + profile.aimNoise * 0.1);
    const angle = Math.atan2(to.row - me.row, to.col - me.col) + slip;
    return { stick: { x: Math.cos(angle), y: Math.sin(angle) }, press: ['a'] };
  }

  private choose(game: BachLogic, me: Hopper): Cell | null {
    const { profile, rng } = this;
    const cost = costs(game, game.way(me) === 1 ? BACH_RULES.rows : 0);
    const free = STEPS.map(({ col, row }) => ({ col: me.col + col, row: me.row + row })).filter(
      (cell) => cost.has(key(cell)) && !game.hoppers.some((other) => same(other, cell)),
    );
    if (free.length === 0) return null;
    if (rng.next() > 0.8 + profile.judgement * 0.15) return rng.pick(free);
    return free.reduce((best, cell) =>
      (cost.get(key(cell)) ?? 99) < (cost.get(key(best)) ?? 99) ? cell : best,
    );
  }
}

/** Bach-Hüpfen für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const BACH_BOT_ADAPTER = kitBotAdapter(BachLogic, BachBot, {
  apply: (game, slot, { stick, press }) => {
    if (stick) game.aim(slot, stick.x, stick.y);
    if (press?.includes('a')) game.hop(slot);
  },
});

export const BACH_INTRUDERS = [
  kitIntruder<BachLogic>('blind', 'Springt sofort irgendwohin nach vorn', (game, slot) => {
    const me = game.hopper(slot);
    if (!me || !game.ready(me)) return null;
    const x = Math.round(Math.sin(game.clock.time * 7));
    return { stick: { x, y: game.way(me) }, press: ['a'] };
  }),
];
