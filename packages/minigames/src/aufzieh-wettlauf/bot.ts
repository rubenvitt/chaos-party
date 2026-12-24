/**
 * Bot für Aufzieh-Wettlauf: nimmt sich vor, wie fest er aufzieht, und lässt kurz vor der
 * Bruchgefahr los. Vor einem Hügel, für den der Schwung nicht reicht, bremst er und zieht neu auf.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  reactionSample,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { AUFZIEH_RULES, AufziehLogic, type Toy } from './logic.ts';

const R = AUFZIEH_RULES;

export class AufziehBot extends KitBot<AufziehLogic> {
  private aim = 0;
  private readyAt = -1;
  private brakeAt = -1;
  /** Letzter Druck: Was unterwegs ist, drückt er nicht noch einmal. */
  private sentAt = -1;

  act(game: AufziehLogic): BotAction | null {
    const { profile, rng } = this;
    const me = game.toy(this.slot);
    if (!me) return null;
    const now = game.clock.time;
    if (now < this.sentAt + 0.25) return null;
    if (me.phase !== 'zieht' && me.phase !== 'rennt') {
      if (me.holding) return null;
      if (this.readyAt < 0) {
        this.readyAt = now + 0.1 + reactionSample(rng, profile.reactionMs) / 2000;
      }
      if (now < this.readyAt) return null;
      return this.wants(now);
    }
    if (me.phase === 'zieht') {
      if (me.spring < this.aim) return null;
      this.sentAt = now;
      return { release: ['b'], press: ['a'] };
    }
    this.readyAt = -1;
    // Rollt er gleich aus, hält er B schon bereit.
    if (me.spring < 0.12 && !me.holding) return this.wants(now);
    return this.brakes(game, me) ? { press: ['a'] } : null;
  }

  /** B drücken und sich vornehmen, wie fest es diesmal wird. */
  private wants(now: number): BotAction {
    this.sentAt = now;
    const { profile, rng } = this;
    // Gute Bots ziehen bis knapp ans Rappeln, schwache viel zu lasch oder viel zu gierig.
    const spread = 0.05 + (1 - profile.judgement) * 0.24;
    this.aim = Math.max(0.35, 0.97 + gaussian(rng) * spread);
    this.readyAt = -1;
    this.decisions++;
    return { hold: ['b'] };
  }

  /** Reicht die Feder nicht über den nächsten Hügel, hält er kurz davor an. */
  private brakes(game: AufziehLogic, me: Toy): boolean {
    const hill = game.hills.find(({ from }) => from > me.distance);
    if (!hill) return false;
    const away = hill.from - me.distance;
    const { flat, up } = R.drain;
    const needs = away * flat + (hill.top - hill.from) * up;
    const { profile, rng } = this;
    if (away > 1.2 + profile.awareness || needs < me.spring) return false;
    if (this.brakeAt !== hill.from) {
      this.brakeAt = hill.from;
      return rng.next() < profile.judgement;
    }
    return false;
  }
}

/** Aufzieh-Wettlauf für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const AUFZIEH_BOT_ADAPTER = kitBotAdapter(AufziehLogic, AufziehBot, {
  apply: (game, slot, { hold, press, release }) => {
    if (hold?.includes('b') || press?.includes('b')) game.wind(slot, true);
    if (press?.includes('b') || release?.includes('b')) game.wind(slot, false);
    if (hold?.includes('a') || press?.includes('a')) game.release(slot);
  },
});

const winder = (upTo: number) => (game: AufziehLogic, slot: number) => {
  const me = game.toys.find((toy) => toy.slot === slot);
  if (me?.phase === 'steht') return { hold: ['b' as const] };
  const done = me?.phase === 'zieht' && me.spring >= upTo;
  return done ? { release: ['b' as const], press: ['a' as const] } : null;
};

export const AUFZIEH_INTRUDERS = [
  kitIntruder<AufziehLogic>('hektisch', 'Zieht immer nur kurz auf', winder(0.35)),
  kitIntruder<AufziehLogic>('gierig', 'Zieht immer sehr fest auf', winder(1.15)),
];
