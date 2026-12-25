/**
 * Bot für Fundbüro: sucht ein Fach, das zu den bekannten Merkmalen passt. Sind noch viele möglich,
 * fragen Könner nach; bei zweien greifen sie zu. Neulinge raten zu früh oder fragen zu viel.
 */
import {
  KitBot,
  kitBotAdapter,
  kitIntruder,
  reactionSample,
  steerAim,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { CELLS, FundLogic, cellAt, type Clerk } from './logic.ts';

export class FundBot extends KitBot<FundLogic> {
  private state = '';
  private actAt = 0;
  private asks = false;
  private cell = 0;
  private readonly tried = new Set<number>();
  private want = -1;

  act(game: FundLogic): BotAction | null {
    const { profile, rng } = this;
    const me = game.clerk(this.slot);
    if (!me) return null;
    const now = game.clock.time;
    if (me.want !== this.want) {
      this.want = me.want;
      this.tried.clear();
    }
    const state = `${me.want} ${me.known} ${me.sulkedAt} ${game.swap?.at}`;
    if (state !== this.state) {
      this.state = state;
      this.think(game, me);
    }
    if (now < this.actAt) return this.looks() ? { stick: { x: 0, y: 0 } } : null;
    if (this.asks) {
      this.asks = false;
      this.decisions++;
      return { press: ['b'] };
    }
    const to = cellAt(this.cell);
    if (Math.hypot(me.hand.x - to.x, me.hand.y - to.y) < 0.4) {
      this.tried.add(game.shelf[this.cell] ?? -1);
      this.actAt = now + 0.25;
      this.decisions++;
      return { stick: { x: 0, y: 0 }, press: ['a'] };
    }
    return this.looks() ? { stick: steerAim(me.hand, to, profile, rng, 0.8) } : null;
  }

  private think(game: FundLogic, me: Clerk): void {
    const { profile, rng } = this;
    const cells = Array.from({ length: CELLS }, (_, cell) => cell).filter(
      (cell) => game.matches(me, cell) && !this.tried.has(game.shelf[cell] ?? -1),
    );
    const near = (cell: number) => {
      const { x, y } = cellAt(cell);
      return Math.hypot(me.hand.x - x, me.hand.y - y);
    };
    // Bei mehreren möglichen Fächern das nächste, meistens.
    const order = [...cells].sort((a, b) => near(a) - near(b));
    const [first = 0] = order;
    const other = order[Math.floor(rng.next() * order.length)] ?? first;
    this.cell = rng.next() < 0.6 ? first : other;
    const patient = 2 + Math.round((1 - profile.judgement) * rng.next() * 6);
    this.asks = me.known < me.clues.length && cells.length > patient;
    const glance = reactionSample(rng, profile.reactionMs, 0.4) / 1000;
    const search = this.asks ? 0 : 0.2 + rng.next() * 0.9;
    this.actAt = Math.max(game.clock.time, me.readyAt) + glance + search;
  }
}

export const FUND_BOT_ADAPTER = kitBotAdapter(FundLogic, FundBot, {
  apply: (game, slot, { press, stick }) => {
    if (stick) game.steer(slot, stick.x, stick.y);
    if (press?.includes('b')) game.ask(slot);
    if (press?.includes('a')) game.grab(slot);
  },
});

export const FUND_INTRUDERS = [
  kitIntruder<FundLogic>('raten', 'Fragt nie nach', (game, _slot, normal) => {
    const action = normal.act(game);
    return action?.press?.includes('b') ? { ...action, press: [] } : action;
  }),
  kitIntruder<FundLogic>('fragen', 'Fragt immer alles', (game, slot, normal) => {
    const me = game.clerk(slot);
    return me && me.known < me.clues.length ? { press: ['b'] } : normal.act(game);
  }),
];
