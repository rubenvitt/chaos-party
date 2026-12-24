/**
 * Bot für das Kartenhaus: wartet auf eine ruhige Hand, hält still, wenn jemand Anlauf zum Niesen
 * nimmt, und niest selbst, wenn bei den anderen viel Offenes steht.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { KartenLogic, type CardHouse } from './logic.ts';

export class KartenBot extends KitBot<KartenLogic> {
  private limit = 0.3;
  private wary = new Map<number, boolean>();

  act(game: KartenLogic): BotAction | null {
    const me = game.table(this.slot);
    if (!me) return null;
    const now = game.clock.time;
    const { profile, rng } = this;
    const looking = this.looks();
    if (looking && this.sneezes(game, me)) {
      this.decisions++;
      return { press: ['b'] };
    }
    if (now < me.readyAt || me.sneezeAt !== null || this.waits(game, me)) return null;
    // Sieht das Zittern mit Verspätung; je besser, desto geduldiger wartet er auf Ruhe.
    const seen = game.tremor(me, now - profile.reactionMs / 2000);
    if (looking) this.limit = 0.36 + profile.aimNoise * (0.4 + gaussian(rng) * 1.2);
    // Steht es schon wacklig, wartet er auf eine wirklich ruhige Hand.
    if (seen > this.limit * (me.wobble > 0.55 ? 0.6 : 1)) return null;
    this.decisions++;
    return { press: ['a'] };
  }

  /** Jemand holt Luft: Nichts Frisches mehr hinlegen. */
  private waits(game: KartenLogic, me: CardHouse): boolean {
    return game.tables.some(({ sneezeAt, slot }) => {
      if (slot === me.slot || sneezeAt === null) return false;
      if (!this.wary.has(sneezeAt))
        this.wary.set(sneezeAt, this.rng.next() < this.profile.awareness);
      return this.wary.get(sneezeAt);
    });
  }

  private sneezes(game: KartenLogic, me: CardHouse): boolean {
    if (!game.canSneeze(me) || me.wobble > 0.6) return false;
    const open = game.tables
      .filter((table) => table !== me)
      .map(({ floor, tents, wobble }) => tents * (floor + 1) * (wobble > 0.4 ? 1.6 : 0.6));
    const loot = open.reduce((sum, value) => sum + value, 0) / open.length;
    return (
      loot > 2.4 - this.profile.judgement && this.rng.next() < 0.2 + this.profile.judgement * 0.3
    );
  }
}

/** Kartenhaus für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const KARTEN_BOT_ADAPTER = kitBotAdapter(KartenLogic, KartenBot, {
  apply: (game, slot, { press }) => {
    if (press?.includes('b')) game.sneeze(slot);
    if (press?.includes('a')) game.place(slot);
  },
});

export const KARTEN_INTRUDERS = [
  kitIntruder<KartenLogic>('hastig', 'Legt, ohne aufs Zittern zu achten', (game, slot) => {
    const me = game.table(slot);
    return me && game.clock.time >= me.readyAt ? { press: ['a'] } : null;
  }),
  kitIntruder<KartenLogic>('heuschnupfen', 'Niest, sobald es geht', (game, slot, normal) => {
    const me = game.table(slot);
    return me && game.canSneeze(me) ? { press: ['b'] } : normal.act(game);
  }),
  kitIntruder<KartenLogic>('brav', 'Niest nie', (game, _slot, normal) => {
    const action = normal.act(game);
    return action?.press?.includes('b') ? null : action;
  }),
];
