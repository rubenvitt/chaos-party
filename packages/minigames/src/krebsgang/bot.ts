/**
 * Bot für Krebsgang: rechnet die Drehung um 90° zurück, steuert um Steine herum und gräbt sich vor
 * Wellen ein, die ihn zurückspülen würden. Schwache Bots verwechseln ab und zu die Richtung.
 */
import {
  KitBot,
  kitBotAdapter,
  kitIntruder,
  noisyStick,
  reactionSample,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { KREBS_RULES, KrebsLogic, type Crab } from './logic.ts';

const R = KREBS_RULES;

/** Stick für eine gewünschte Laufrichtung: die Drehung des Krebses rückwärts. */
function sideways(angle: number): number {
  return angle + Math.PI / 2;
}

export class KrebsBot extends KitBot<KrebsLogic> {
  private confusedUntil = 0;
  private legs = 0;

  act(game: KrebsLogic): BotAction | null {
    const me = game.crab(this.slot);
    if (!me) return null;
    const { profile, rng } = this;
    const now = game.clock.time;
    if (me.legs !== this.legs) {
      this.legs = me.legs;
      // Beim Umdrehen kommt man leicht durcheinander.
      if (rng.next() < profile.falseStart) {
        this.confusedUntil = now + reactionSample(rng, profile.reactionMs) / 1000;
      }
    }
    if (!this.looks()) return null;
    if (this.digs(game, me)) return { stick: { x: 0, y: 0 } };
    const angle = this.course(game, me);
    if (now < this.confusedUntil) return { stick: noisyStick(angle, profile, rng) };
    this.decisions++;
    return { stick: noisyStick(sideways(angle), profile, rng) };
  }

  private digs(game: KrebsLogic, me: Crab): boolean {
    const { wave } = game;
    if (!wave || wave.way === game.way(me)) return false;
    this.senses.see(wave.id, game.clock.time);
    if (!this.senses.noticed(wave.id, game.clock.time, true)) return false;
    const hitsAt = wave.at + (me.x * wave.way + R.halfX + 1) / R.wave.speed;
    const inS = hitsAt - game.clock.time;
    return inS > -0.05 && inS < 0.2 + this.profile.reactionMs / 1500;
  }

  /** Laufrichtung zur Burg, durch die nächste Lücke zwischen den Steinen. */
  private course(game: KrebsLogic, me: Crab): number {
    const way = game.way(me);
    const room = R.rockGap + 0.2;
    const near = game.rocks.filter(({ x }) => (x - me.x) * way > -0.9 && (x - me.x) * way < 2.8);
    const ahead = near.filter(({ x, z }) => (x - me.x) * way > -0.2 && Math.abs(z - me.z) < room);
    if (ahead.length === 0) {
      return Math.atan2(Math.abs(me.z) > R.halfZ - 0.6 ? -Math.sign(me.z) * 0.2 : 0, way);
    }
    const gaps = near
      .flatMap(({ z }) => [z - room - 0.01, z + room + 0.01])
      .filter((z) => Math.abs(z) <= R.halfZ && near.every((rock) => Math.abs(rock.z - z) >= room))
      .sort((a, b) => Math.abs(a - me.z) - Math.abs(b - me.z));
    const aside = (gaps[0] ?? 0) - me.z;
    const close = Math.min(...ahead.map(({ x }) => (x - me.x) * way));
    return Math.atan2(aside, way * Math.max(0.15, close - 0.7));
  }
}

/** Krebsgang für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const KREBS_BOT_ADAPTER = kitBotAdapter(KrebsLogic, KrebsBot, {
  apply: (game, slot, { stick }) => {
    if (stick) game.steer(slot, stick.x, stick.y);
  },
});

export const KREBS_INTRUDERS = [
  kitIntruder<KrebsLogic>('querkopf', 'Läuft stur hin und her, gräbt nie', (game, slot) => {
    const me = game.crab(slot);
    return { stick: { x: 0.3 * Math.sin(game.clock.time * 2), y: me ? game.way(me) : 0 } };
  }),
  kitIntruder<KrebsLogic>('geradeaus', 'Lenkt wie bei einer normalen Figur', (game, slot) => {
    const me = game.crab(slot);
    return { stick: { x: me ? game.way(me) : 0, y: 0 } };
  }),
];
