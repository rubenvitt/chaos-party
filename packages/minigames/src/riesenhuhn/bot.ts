/**
 * Bot für das Riesenhuhn: Das Huhn läuft vor den Küken her und legt, wenn sie dicht dran sind. Küken
 * holen das nächste Korn und laufen vor Eiern weg, die sie bemerkt haben.
 */
import {
  distance,
  gaussian,
  isStunned,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  noisyStick,
  stickOnto,
  stickTo,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { HEN_RULES as R, HenLogic, type Chick } from './logic.ts';

export class HenBot extends KitBot<HenLogic> {
  /** Eier, die dieser Bot übersieht, und solche, die er kennt. */
  private readonly missed = new Map<number, boolean>();

  act(game: HenLogic): BotAction | null {
    const now = game.clock.time;
    const chick = game.chick(this.slot);
    if (chick) {
      this.settle(0.4);
      for (const { id } of game.eggs) {
        this.senses.see(id, now);
        if (!this.missed.has(id)) {
          this.missed.set(id, this.rng.next() > 0.5 + this.profile.awareness * 0.25);
        }
      }
    }
    if (!this.looks()) return null;
    return chick ? this.scurry(game, chick, now) : this.strut(game);
  }

  private strut(game: HenLogic): BotAction {
    const { profile, rng } = this;
    const { hen } = game;
    const now = game.clock.time;
    const prey = game.chicks
      .filter((chick) => now >= chick.safeUntil - 0.6)
      .sort((a, b) => distance(a, hen) - distance(b, hen));
    const next = prey[0];
    if (!next) return { stick: stickTo(hen, { x: 0, z: 0 }, profile, rng, 0.5) };
    // Vorhalten: dorthin, wo das Küken gleich ist.
    const ahead = 0.5 * profile.awareness;
    const aim = {
      x: next.x + next.stickX * R.chick * ahead,
      z: next.z + next.stickY * R.chick * ahead,
    };
    const stick = stickTo(hen, aim, profile, rng, 0.2);
    const guess = gaussian(rng) * profile.aimNoise * 4;
    const near = prey.filter(
      (chick) => distance(chick, hen) + guess < 2.2 - profile.judgement * 0.4,
    ).length;
    const eager = near > 1 || game.belly >= 3 || rng.next() < 0.8;
    const lays = near > 0 && game.belly > 0 && eager && rng.next() > profile.lapse * 2;
    return lays ? { stick, press: ['a'] } : { stick };
  }

  private scurry(game: HenLogic, me: Chick, now: number): BotAction | null {
    const { profile, rng } = this;
    if (isStunned(me, now)) return null;
    const egg = game.eggs
      .filter((entry) => this.senses.noticed(entry.id, now) && !this.missed.get(entry.id))
      .filter((entry) => distance(entry, me) < R.blast + 0.35)
      .sort((a, b) => a.burstAt - b.burstAt)[0];
    if (egg && now >= me.safeUntil - 0.4) {
      const stick = noisyStick(Math.atan2(me.z - egg.z, me.x - egg.x), profile, rng);
      const late = egg.burstAt - now < 0.45 && distance(egg, me) < R.blast - 0.3;
      return late && rng.next() < profile.awareness ? { stick, press: ['a'] } : { stick };
    }
    const grain = game.grains
      .map((entry) => {
        const boom = game.eggs.some((e) => distance(e, entry) < R.blast) ? 3 : 0;
        const crowd = game.chicks.some((c) => c !== me && distance(c, entry) < distance(me, entry));
        const cost = distance(entry, me) + boom * profile.judgement + (crowd ? 1 : 0);
        return { entry, cost };
      })
      .sort((a, b) => a.cost - b.cost)[0]?.entry;
    if (grain) return { stick: stickOnto(me, grain, profile, rng, R.chick) };
    return { stick: stickTo(me, game.hen, profile, rng, 3.2) };
  }
}

/** Riesenhuhn für die Fairness-Prüfung (`soloHarness`). */
export const HEN_BOT_ADAPTER = kitBotAdapter(HenLogic, HenBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('a')) game.press(slot);
  },
});

/** Huhn steht in der Mitte und legt nur / Küken klebt am Huhn. */
export const HEN_INTRUDERS = [
  kitIntruder<HenLogic>('stur', 'Steht und legt nur / klebt am Huhn', (game, slot) => {
    const me = game.chick(slot);
    if (!me) return { stick: { x: 0, y: 0 }, press: ['a'] };
    const angle = Math.atan2(game.hen.z - me.z, game.hen.x - me.x);
    return { stick: { x: Math.cos(angle), y: Math.sin(angle) } };
  }),
];
