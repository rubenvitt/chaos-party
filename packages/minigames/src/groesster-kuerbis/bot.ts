/**
 * Bot für Größter Kürbis: schätzt die Größen, fällt mit schlechtem Urteil auf die Perspektive herein
 * (Nahes wirkt größer) und meidet Kürbisse, bei denen schon jemand steht. Unterwegs schaut er
 * zweimal genauer hin und weicht auf einen Kürbis aus, den er noch erreicht, statt zu teilen.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  stickOnto,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { KUERBIS_RULES as R, KuerbisLogic, type Farmer } from './logic.ts';

const LOOKS = 3;

export class KuerbisBot extends KitBot<KuerbisLogic> {
  private round = -1;
  private goal: number | null = null;
  private thinkAt = 0;
  private looked = 0;

  act(game: KuerbisLogic): BotAction | null {
    const me = game.farmer(this.slot);
    if (!me || game.rounds.phase !== 'fragen' || !this.looks()) return null;
    const { profile, rng } = this;
    const now = game.clock.time;
    if (this.round !== game.rounds.round) {
      this.round = game.rounds.round;
      this.goal = null;
      this.looked = 0;
      this.thinkAt = now + profile.reactionMs / 1000 + rng.next() * 0.4;
    }
    if (now >= this.thinkAt && this.looked < LOOKS) {
      this.goal = this.choose(game, me);
      this.looked++;
      this.thinkAt = now + 1.4 + rng.next() * 0.5;
      this.decisions++;
    }
    const goal = game.pumpkins.find(({ id }) => id === this.goal);
    if (!goal) return { stick: { x: 0, y: 0 } };
    // Auf der eigenen Seite davor stehen bleiben.
    const way = Math.hypot(me.x - goal.x, me.z - goal.z) || 1;
    const stand = goal.size / 2 + 0.5;
    const to = {
      x: goal.x + ((me.x - goal.x) / way) * stand,
      z: goal.z + ((me.z - goal.z) / way) * stand,
    };
    return { stick: stickOnto(me, to, profile, rng, 6) };
  }

  private choose(game: KuerbisLogic, me: Farmer): number | null {
    const { profile, rng } = this;
    const close = [1, 0.55, 0.4][this.looked] ?? 1;
    const reach = (R.askS - game.rounds.since(game.clock.time)) * 5.4 + R.reach;
    const blur = (0.02 + (1 - profile.judgement) ** 1.5 * 0.6) * close;
    const trick = (1 - profile.judgement) * 0.045 * close;
    const seen = game.pumpkins.map((pumpkin) => {
      const size = pumpkin.size * (1 - trick * pumpkin.z) * (1 + gaussian(rng) * blur);
      const gap = (who: Farmer) => Math.hypot(pumpkin.x - who.x, pumpkin.z - who.z);
      // Wer näher dran ist und schon fast dort, wird ihn wohl nehmen.
      const crowd = game.farmers.filter((other) => {
        return other !== me && gap(other) < Math.min(gap(me), pumpkin.size / 2 + 2.4);
      }).length;
      const far = gap(me) - pumpkin.size / 2 > reach;
      return { id: pumpkin.id, size, crowd, far };
    });
    seen.sort((a, b) => b.size - a.size);
    const worth = (n: number) => {
      const crowd = rng.next() < profile.awareness ? (seen[n]?.crowd ?? 0) : 0;
      return seen[n]?.far ? -1 : (R.prizes[n] ?? 0) / (1 + crowd);
    };
    const values = seen.map((_, n) => worth(n));
    return seen[values.indexOf(Math.max(...values))]?.id ?? null;
  }
}

/** Größter Kürbis für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const KUERBIS_BOT_ADAPTER = kitBotAdapter(KuerbisLogic, KuerbisBot, {
  apply: (game, slot, { stick }) => {
    if (stick) game.setStick(slot, stick.x, stick.y);
  },
});

export const KUERBIS_INTRUDERS = [
  kitIntruder<KuerbisLogic>('faul', 'Nimmt immer den nächstbesten Kürbis', (game, slot) => {
    const me = game.farmer(slot);
    const [first] = game.pumpkins;
    if (!me || !first) return null;
    return { stick: stickOf(me, first) };
  }),
  kitIntruder<KuerbisLogic>('hinten', 'Rennt immer zum hintersten Kürbis', (game, slot) => {
    const me = game.farmer(slot);
    const last = game.pumpkins.at(-1);
    if (!me || !last) return null;
    return { stick: stickOf(me, last) };
  }),
];

function stickOf(me: Farmer, to: { readonly x: number; readonly z: number }) {
  const gap = Math.hypot(to.x - me.x, to.z - me.z) || 1;
  return gap < 1.7 ? { x: 0, y: 0 } : { x: (to.x - me.x) / gap, y: (to.z - me.z) / gap };
}
