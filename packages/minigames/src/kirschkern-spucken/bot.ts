/**
 * Bot für Kirschkern-Spucken: lädt knapp unter „platzt“, sucht den besten Winkel für den Wind und
 * drückt, wenn das Pendel dort vorbeikommt. Wer aufpasst, meidet die Spatzen.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { flyPit, KERN_RULES as R, KernLogic, launchPit, swingDeg, type Spitter } from './logic.ts';

/** Weite für einen Winkel; `birds` rechnet die Spatzen an ihrem Platz mit. */
export function distance(game: KernLogic, power: number, deg: number, birds: boolean): number {
  const pit = { d: 0, h: R.mouthY as number, ...launchPit(power, deg) };
  while (pit.h > 0) {
    flyPit(pit, game.wind, 1 / 20);
    const near = ({ d, h }: { d: number; h: number }) =>
      Math.hypot(d - pit.d, h - pit.h) < R.snapR + 0.35;
    if (birds && game.sparrows.some(near)) return pit.d / 2;
  }
  return pit.d;
}

export class KernBot extends KitBot<KernLogic> {
  private phase = '';
  private actAt = 0;

  act(game: KernLogic): BotAction | null {
    const me = game.spitter(this.slot);
    if (!me) return null;
    const { profile, rng } = this;
    const now = game.clock.time;
    if (this.phase !== me.phase) {
      this.phase = me.phase;
      this.actAt = now + (profile.reactionMs / 1000) * (0.6 + rng.next());
      const slip = (gaussian(rng) * profile.timingSdMs) / 1000;
      // Sicherheitsabstand zum Platzen: Je zittriger, desto früher loslassen.
      if (me.phase === 'backen') {
        this.actAt = now + R.chargeS - (profile.timingSdMs / 1000) * 0.9 + slip;
      }
      if (me.phase === 'winkel') this.actAt = this.aim(game, me, now) + slip * 0.8;
    }
    if (now < this.actAt) return null;
    this.actAt = Infinity;
    if (me.phase === 'bereit') return { hold: ['a'] };
    if (me.phase === 'backen') return { release: ['a'] };
    if (me.phase !== 'winkel') return null;
    this.decisions++;
    return { press: ['a'], release: ['a'] };
  }

  /** Zeitpunkt, zu dem das Pendel den besten Winkel zeigt. */
  private aim(game: KernLogic, me: Spitter, now: number): number {
    const { profile, rng } = this;
    const careful = rng.next() < profile.awareness;
    const knows = rng.next() < profile.judgement;
    let best = { at: 0, metres: -1 };
    for (let at = profile.reactionMs / 1000; at < R.swingS * 1.3; at += R.swingS / 40) {
      const deg = swingDeg(at);
      // Ohne Überblick gilt die Faustregel 45 Grad.
      const metres = knows ? distance(game, me.power, deg, careful) : 90 - Math.abs(deg - 45);
      if (metres > best.metres + 0.05) best = { at, metres };
    }
    return now + best.at;
  }
}

/** Kirschkern-Spucken für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const KERN_BOT_ADAPTER = kitBotAdapter(KernLogic, KernBot, {
  apply: (game, slot, action) => {
    if (action.press?.includes('a') || action.hold?.includes('a')) game.press(slot);
    if (action.release?.includes('a')) game.release(slot);
  },
});

export const KERN_INTRUDERS = [
  kitIntruder<KernLogic>('halb', 'Bläst die Backen nur halb auf', (game, slot, normal) => {
    const me = game.spitter(slot);
    const action = normal.act(game);
    if (me?.phase === 'backen') return me.power >= 0.5 ? { release: ['a'] } : null;
    return action;
  }),
  kitIntruder<KernLogic>('flach', 'Spuckt immer ganz flach', (game, slot, normal) => {
    const me = game.spitter(slot);
    const action = normal.act(game);
    return me?.phase === 'winkel' ? { press: ['a'], release: ['a'] } : action;
  }),
];
