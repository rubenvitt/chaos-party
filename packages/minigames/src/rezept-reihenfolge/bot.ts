/**
 * Bot für Rezept-Reihenfolge: merkt sich Zutat für Zutat einen Teil des Rezepts und wirft, wenn die
 * nächste vor ihm liegt. Weiß er sie nicht mehr, wartet er meist ab; Ungeduldige raten.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  recallChance,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { PLACE, REZEPT_RULES as R, RezeptLogic } from './logic.ts';

export class RezeptBot extends KitBot<RezeptLogic> {
  private recipe: readonly number[] = [];
  private known: (number | null)[] = [];
  private pressAt = 0;
  private lastFront = -1;
  private noticed = 0;
  private noticeAt = 0;

  act(game: RezeptLogic): BotAction | null {
    const { profile, rng } = this;
    const now = game.clock.time;
    const me = game.cook(this.slot);
    if (!me) return null;
    if (game.recipe !== this.recipe) this.read(game.recipe);
    if (!game.cooking || game.isWet(me)) return null;
    // Dass jemand anders getroffen hat, merkt er erst nach seiner Reaktionszeit.
    if (this.noticed !== game.done) {
      this.noticed = game.done;
      this.noticeAt = now + (profile.reactionMs * 0.6) / 1000;
    }
    if (this.pressAt > 0 && now >= this.pressAt) {
      this.pressAt = 0;
      return { press: ['a'] };
    }
    const front = game.inFront(me);
    if (!front || front.kind === this.lastFront || now < this.noticeAt) return null;
    this.lastFront = front.kind;
    this.decisions++;
    // Wer noch fliegt, zählt mit: Danach ist die übernächste Zutat dran.
    const flying = rng.next() < profile.awareness ? this.incoming(game) : 0;
    if (game.hinted) this.known[game.done] = game.recipe[game.done] ?? null;
    const next = this.known[game.done + flying];
    if (next === undefined) return null;
    const guess = next === null && rng.next() < 0.03 + (1 - profile.judgement) * 0.13;
    if (front.kind !== next && !guess) return null;
    if (rng.next() < profile.lapse) return null;
    const passS = PLACE / Math.abs(game.spin);
    const wait = (profile.reactionMs * 0.7 + gaussian(rng) * profile.timingSdMs) / 1000;
    this.pressAt = now + Math.min(passS * 0.95, Math.max(0.05, wait));
    return null;
  }

  private incoming(game: RezeptLogic): number {
    let next = game.done;
    for (const { kind } of game.flights.list) if (kind === game.recipe[next]) next++;
    return next - game.done;
  }

  private read(recipe: readonly number[]): void {
    this.recipe = recipe;
    this.lastFront = -1;
    this.pressAt = 0;
    const chance = recallChance(this.profile, recipe.length);
    this.known = recipe.map((kind, index) => {
      // Anfang und Ende einer Liste behält man besser als die Mitte.
      const edge = index === 0 || index === recipe.length - 1 ? 0.1 : 0;
      return this.rng.next() < chance + edge ? kind : null;
    });
  }
}

/** Rezept-Reihenfolge für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const REZEPT_BOT_ADAPTER = kitBotAdapter(RezeptLogic, RezeptBot, {
  apply: (game, slot, { press }) => {
    if (press?.includes('a')) game.throwIn(slot);
  },
});

export const REZEPT_INTRUDERS = [
  kitIntruder<RezeptLogic>('stur', 'Wirft immer dieselbe Zutat', (game, slot) => {
    const me = game.cook(slot);
    const front = me && game.inFront(me);
    return front?.kind === R.kinds - 1 ? { press: ['a'] } : null;
  }),
];
