/**
 * Bot für Schatzgrube: hält Abstand zum Wasser. Wer es gut einschätzt, lässt genau so viel Luft, wie
 * ein Schwall frisst; Neulinge steigen viel zu früh aus oder viel zu spät.
 */
import { KitBot, kitBotAdapter, kitIntruder, type BotAction } from '@chaos-party/minigame-kit';
import { GRUBEN_RULES as R, GrubenLogic } from './logic.ts';

/** Luft bis zum Wasser (Schichten), mit der ein guter Bot aussteigt. */
const MARGIN = 1.9;
const SLOPPY = [0.4, 6] as const;

export class GrubenBot extends KitBot<GrubenLogic> {
  private margin: number | null = null;
  private pressAt = 0;

  act(game: GrubenLogic): BotAction | null {
    const { profile, rng } = this;
    const me = game.digger(this.slot);
    const now = game.clock.time;
    if (me?.state !== 'graben') {
      this.margin = null;
      return null;
    }
    this.margin ??= this.plan();
    const { gush, mole } = game;
    if (gush) this.senses.see(gush.at, now);
    if (mole) this.senses.see(-mole.at, now);
    if (now < this.pressAt || now < me.busyUntil - R.eagerS * 0.8) return null;
    this.pressAt = now + profile.reactionMs / 4000 + rng.next() * 0.06;
    const warned = gush !== null && this.senses.noticed(gush.at, now, true);
    const robbed = mole?.target === me && this.senses.noticed(-mole.at, now, true);
    const air = game.water - me.floor;
    const left = game.clock.remainingS - me.floor / R.climb;
    const flee = air < this.margin + (warned ? 1 : 0) || (robbed && me.floor > 5) || left < 0.7;
    this.decisions++;
    if (me.floor > 0 && (flee || me.floor >= R.rock)) return { press: ['b'] };
    // Am Ende einer Flut lohnt sich keine neue Grube mehr.
    return air > this.margin && left > 1 ? { press: ['a'] } : null;
  }

  private plan(): number {
    const { profile, rng } = this;
    if (rng.next() < profile.judgement) return MARGIN + rng.next() * 0.8;
    return SLOPPY[0] + rng.next() * (SLOPPY[1] - SLOPPY[0]);
  }
}

/** Schatzgrube für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const GRUBEN_BOT_ADAPTER = kitBotAdapter(GrubenLogic, GrubenBot, {
  apply: (game, slot, { press }) => {
    if (press?.includes('b')) game.climb(slot);
    if (press?.includes('a')) game.dig(slot);
  },
});

export const GRUBEN_INTRUDERS = [
  kitIntruder<GrubenLogic>('hase', 'Klettert nach drei Schichten raus', (game, slot) => {
    return { press: [(game.digger(slot)?.floor ?? 0) >= 3 ? 'b' : 'a'] };
  }),
  kitIntruder<GrubenLogic>('gierig', 'Gräbt immer bis zum Fels', (game, slot) => {
    return { press: [(game.digger(slot)?.floor ?? 0) >= R.rock ? 'b' : 'a'] };
  }),
];
