/**
 * Bot für das Busch-Versteck: Die suchende Person merkt sich nur, was alle sehen (Rascheln und
 * Vögel), und stupst den verdächtigsten Busch. Versteckte naschen, ruhen wie ein Busch und lassen
 * einen anderen rascheln, wenn es eng wird.
 */
import {
  distance,
  isStunned,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  stickOnto,
  stickTo,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { BUSH_RULES as R, BushLogic, type Berry, type Bush } from './logic.ts';

export class BushBot extends KitBot<BushLogic> {
  /** Verdacht je Busch und bis wann das letzte Rascheln schon gezählt ist. */
  private readonly doubt = new Map<number, number>();
  private readonly counted = new Map<number, number>();
  private restUntil = 0;
  private calmUntil = 0;
  private pick: Berry | null = null;
  private pickUntil = 0;

  act(game: BushLogic): BotAction | null {
    if (!this.looks()) return null;
    const bush = game.bushOf(this.slot);
    if (!bush) this.settle(0.4);
    return bush ? this.nibble(game, bush) : this.search(game);
  }

  private search(game: BushLogic): BotAction | null {
    const { profile, rng } = this;
    const now = game.clock.time;
    const me = game.seeker;
    for (const bush of game.bushes) {
      const old = (this.doubt.get(bush.id) ?? 0) * 0.995;
      const fresh = game.rustles(bush) && now >= (this.counted.get(bush.id) ?? 0);
      if (fresh) this.counted.set(bush.id, now + R.rustleS);
      const seen = fresh && rng.next() < profile.awareness ? 1 : 0;
      const birds = game.hasBirds(bush) ? 0.1 : 0;
      this.doubt.set(bush.id, old + seen + birds);
    }
    if (isStunned(me, now)) return null;
    const worth = (bush: Bush) =>
      (this.doubt.get(bush.id) ?? 0) * (0.4 + profile.judgement) - distance(bush, me) * 0.18;
    const target = [...game.bushes].sort((a, b) => worth(b) - worth(a))[0];
    if (!target) return null;
    const stick = stickTo(me, target, profile, rng, 0.3);
    const sure = (this.doubt.get(target.id) ?? 0) > 0.5 + profile.judgement;
    const close = distance(target, me) < R.poke - 0.2 && game.nearestBush(me) === target;
    if (!close || !sure) return { stick };
    // Danach ist der Busch aus dem Verdacht: Igel oder leer.
    this.doubt.set(target.id, 0);
    return { stick, press: ['a'] };
  }

  private nibble(game: BushLogic, me: Bush): BotAction {
    const { profile, rng } = this;
    const now = game.clock.time;
    const still = { x: 0, y: 0 };
    const near = distance(me, game.seeker) < 2.2;
    const press: ['a'] = ['a'];
    const decoy = near && rng.next() < profile.awareness * 0.25 ? { press } : {};
    if (now < this.restUntil) return { stick: still, ...decoy };
    // Kommt sie nah, tut ein kluger Busch so, als ruhe er.
    if (near && now > this.calmUntil && rng.next() < profile.judgement * 0.3) {
      this.calmUntil = now + 4;
      this.restUntil = now + 0.8 + rng.next();
    } else if (rng.next() < 0.03) {
      this.restUntil = now + rng.next() * 1.2;
    }
    const best = game.berries
      .filter((berry) => now >= berry.readyAt - 0.5)
      .map((berry) => {
        const risk = Math.max(0, 2.5 - distance(berry, game.seeker)) * profile.judgement;
        return { berry, cost: distance(berry, me) + risk };
      })
      .sort((a, b) => a.cost - b.cost)[0]?.berry;
    // Wer planlos nascht, läuft oft zur falschen Beere.
    if (now > this.pickUntil) {
      this.pickUntil = now + 2;
      this.pick = rng.next() < 0.35 + profile.judgement * 0.7 ? null : rng.pick(game.berries);
    }
    const goal = this.pick ?? best;
    return { stick: goal ? stickOnto(me, goal, profile, rng, R.bush) : still, ...decoy };
  }
}

/** Busch-Versteck für die Fairness-Prüfung (`soloHarness`). */
export const BUSH_BOT_ADAPTER = kitBotAdapter(BushLogic, BushBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('a')) game.press(slot);
  },
});

/** Stupst jeden Busch der Reihe nach / rührt sich nie. */
export const BUSH_INTRUDERS = [
  kitIntruder<BushLogic>('wahllos', 'Stupst jeden Busch / rührt sich nie', (game, slot) => {
    if (game.bushOf(slot)) return { stick: { x: 0, y: 0 } };
    const bush = game.nearestBush(game.seeker);
    if (!bush) return null;
    const angle = Math.atan2(bush.z - game.seeker.z, bush.x - game.seeker.x);
    return { stick: { x: Math.cos(angle), y: Math.sin(angle) }, press: ['a'] };
  }),
];
