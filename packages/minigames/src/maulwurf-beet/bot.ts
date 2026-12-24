/**
 * Bot für Maulwurf-Beet: nimmt sich den dringendsten Maulwurf vor (mit gutem Urteil zuerst den
 * goldenen), braucht Zeit zum Zielen und erwischt mit unruhiger Hand mal das falsche Loch.
 */
import {
  KitBot,
  gaussian,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { BeetLogic, HOLES, type Bed, type Mole } from './logic.ts';

const stickFor = (hole: number): { x: number; y: number } => {
  const [x, y] = HOLES[hole] ?? HOLES[0];
  return { x, y };
};

/** Kurze Pause nach dem Schlag (s). */
const REST_S = 0.25;

export class BeetBot extends KitBot<BeetLogic> {
  private target: number | null = null;
  private hitAt = 0;
  /** Nach dem eigenen Schlag erst schauen, was passiert ist (auch mit langsamer Leitung). */
  private restUntil = 0;
  private readonly skipped = new Set<number>();

  act(game: BeetLogic): BotAction | null {
    const bed = game.bed(this.slot);
    const now = game.clock.time;
    if (!bed || now < Math.max(bed.readyAt, this.restUntil)) return null;
    if (this.target !== null) {
      if (now < this.hitAt) return null;
      this.target = null;
      this.restUntil = now + REST_S;
      return { press: ['a'] };
    }
    const mole = this.choose(bed, now);
    if (!mole) return null;
    const { profile, rng } = this;
    this.target = mole.id;
    this.decisions++;
    const aimS = (profile.reactionMs * 0.55 + gaussian(rng) * profile.timingSdMs * 0.5) / 1000;
    this.hitAt = now + Math.max(0.06, aimS);
    const slips = rng.next() < profile.aimNoise * 0.38;
    return { stick: stickFor(slips ? Math.floor(rng.next() * HOLES.length) : mole.hole) };
  }

  private choose(bed: Bed, now: number): Mole | undefined {
    const { profile, rng } = this;
    for (const mole of bed.moles) this.senses.see(mole.id, mole.bornAt);
    const seen = bed.moles.filter((mole) => {
      if (!this.senses.noticed(mole.id, now) || this.skipped.has(mole.id)) return false;
      if (mole.hits === 0 && rng.next() < profile.lapse * 0.05) this.skipped.add(mole.id);
      return true;
    });
    const wise = rng.next() < profile.judgement;
    const rank = (mole: Mole) => mole.stealAt - (wise && mole.kind === 'gold' ? 3 : 0);
    return wise ? seen.sort((a, b) => rank(a) - rank(b))[0] : seen.at(-1);
  }
}

/** Maulwurf-Beet für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const BEET_BOT_ADAPTER = kitBotAdapter(BeetLogic, BeetBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('a')) game.whack(slot);
  },
});

/** Störer: kümmert sich nur um den goldenen Maulwurf und lässt sein Beet plündern. */
export const BEET_INTRUDERS = [
  kitIntruder<BeetLogic>('goldgier', 'Goldgierig (haut nur Gold)', (game, slot, normal) => {
    const gold = game.bed(slot)?.moles.some((mole) => mole.kind === 'gold');
    return gold ? normal.act(game) : null;
  }),
];
