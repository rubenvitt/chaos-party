/**
 * Bot der Karottenstaffel: läuft los, springt vor Hürden und wenn der Hase sich duckt. Wartende
 * werfen ein Blatt, sobald der Hase auf der eigenen Bahn hinter der Karotte her ist.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  reactionSample,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { RELAY_RULES as R, RelayLogic, type Relay } from './logic.ts';

export class RelayBot extends KitBot<RelayLogic> {
  private windSeen = 0;
  private hopAt = Infinity;
  /** Hürde, für die schon entschieden ist, wo abgesprungen wird. */
  private hurdle: number | null = null;
  private jumpFrom = 0;
  private leafAt = Infinity;

  act(game: RelayLogic): BotAction | null {
    return game.runs(this.slot) ? this.run(game) : this.wait(game);
  }

  private run(game: RelayLogic): BotAction | null {
    const { profile, rng } = this;
    const team = game.teamOf(this.slot);
    const now = game.clock.time;
    this.leafAt = Infinity;
    if (now < team.tripUntil) {
      this.hurdle = null;
      return null;
    }
    const { hare } = game;
    if (hare.state === 'wind' && hare.lane === team.side && hare.until !== this.windSeen) {
      this.windSeen = hare.until;
      const late = reactionSample(rng, profile.reactionMs * 0.62) / 1000;
      if (rng.next() < profile.awareness + 0.1) this.hopAt = Math.max(now + late, hare.until - 0.3);
    }
    this.plan(team);
    const jumps = this.hurdle !== null && (team.x - this.jumpFrom) * team.dir >= 0;
    if (jumps || now >= this.hopAt) {
      this.hopAt = Infinity;
      if (jumps) this.jumpFrom = team.dir * 99;
      this.decisions++;
      return { stick: { x: team.dir, y: 0 }, press: ['a'] };
    }
    return this.looks() ? { stick: { x: team.dir, y: 0 } } : null;
  }

  private plan(team: Relay): void {
    const { profile, rng } = this;
    const next = R.hurdles.filter((at) => at !== team.fallen && (at - team.x) * team.dir > 0.1);
    const near = next.sort((a, b) => (a - b) * team.dir)[0] ?? null;
    if (near === this.hurdle) return;
    this.hurdle = near;
    if (near === null) return;
    const slack = gaussian(rng) * (profile.timingSdMs / 1000) * 4.2;
    const misses = rng.next() < profile.lapse * 0.8;
    this.jumpFrom = near - team.dir * (misses ? 0.05 : Math.max(0.42, 1 + slack));
  }

  private wait(game: RelayLogic): BotAction | null {
    const { profile, rng } = this;
    const { hare } = game;
    const now = game.clock.time;
    this.hurdle = null;
    const ours = hare.lane === game.sideOf(this.slot) && hare.state !== 'move';
    if (!ours || !game.leafReady(this.slot)) {
      this.leafAt = Infinity;
      return null;
    }
    if (this.leafAt === Infinity) {
      const slow = (1 - profile.judgement) * rng.next() * 2.5;
      this.leafAt = now + reactionSample(rng, profile.reactionMs) / 1000 + slow;
    }
    if (now < this.leafAt) return null;
    this.leafAt = Infinity;
    this.decisions++;
    return { press: ['a'] };
  }
}

/** Karottenstaffel für die Fairness-Prüfung (`pairHarness`). */
export const RELAY_BOT_ADAPTER = kitBotAdapter(RelayLogic, RelayBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x);
    if (action.press?.includes('a')) game.press(slot);
  },
});

/** Hüpft im festen Takt statt nach Gefühl. */
export const RELAY_INTRUDERS = [
  kitIntruder<RelayLogic>('takt', 'Hüpft im Takt', (game, slot, normal) => {
    const action = normal.act(game);
    const beat = Math.floor(game.clock.time * 60) % 45 === 0;
    if (!game.runs(slot)) return action;
    return { stick: { x: game.teamOf(slot).dir, y: 0 }, ...(beat ? { press: ['a'] } : {}) };
  }),
];
