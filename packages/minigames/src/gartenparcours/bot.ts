/**
 * Bot für Gartenparcours: läuft möglichst innen im Kreis, springt vor Schlauch, Hecke und Beet ab
 * und weicht Rechen aus, die er bemerkt.
 */
import {
  gaussian,
  isHopping,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  noisyStick,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { GARTEN_RULES, GartenLogic, type Runner } from './logic.ts';

const R = GARTEN_RULES;
const TURN = Math.PI * 2;
/** Stellen zum Abspringen und wie viele Sekunden vorher. */
const LEAPS = [
  { angle: R.hose.angle, early: 0.3 },
  { angle: R.hedge.angle, early: 0.3 },
  { angle: R.mud.from, early: 0.1 },
];

export class ParcoursBot extends KitBot<GartenLogic> {
  private leap = { index: -1, early: 0 };
  private jumped = -1;

  act(game: GartenLogic): BotAction | null {
    const me = game.runner(this.slot);
    if (!me || game.clock.time < me.stunUntil) return null;
    const radius = Math.hypot(me.x, me.z);
    if (!isHopping(me.hop, game.clock.time) && this.leaps(me, radius)) {
      this.decisions++;
      return { press: ['a'] };
    }
    if (!this.looks()) return null;
    const want = this.track(game, me);
    const ahead = Math.atan2(me.z, me.x) + Math.PI / 2;
    // Nach innen lenken, wenn er zu weit außen ist. In der Kurve hält das auch die Bahn.
    const inward = Math.max(-1, Math.min(1, (radius - want) * 0.7 + 0.1));
    return { stick: noisyStick(ahead + inward, this.profile, this.rng) };
  }

  /** Nächstes Hindernis: einmal je Stelle entscheiden, wann und ob er springt. */
  private leaps(me: Runner, radius: number): boolean {
    const { profile, rng } = this;
    const at = ((me.angle % TURN) + TURN) % TURN;
    const index = LEAPS.findIndex(({ angle }) => angle > at);
    const spot = LEAPS[index];
    if (!spot) {
      this.leap.index = -1;
      return false;
    }
    if (this.leap.index !== index) {
      const slip = (gaussian(rng) * profile.timingSdMs * 0.7) / 1000;
      const asleep = rng.next() < profile.lapse;
      this.leap = { index, early: asleep ? -1 : spot.early + slip };
      this.jumped = -1;
    }
    const inS = ((spot.angle - at) * radius) / R.speed;
    if (inS > this.leap.early) {
      // Verschlafen: Vor der Hecke fällt es ihm nach dem Aufprall wieder ein.
      if (this.leap.early < 0) this.leap.early = inS < 0.05 ? 0.3 : -1;
      return false;
    }
    if (this.jumped === index) {
      this.leap.index = -1;
      return false;
    }
    this.jumped = index;
    return true;
  }

  /** Abstand zur Mitte, auf dem er laufen will: innen, außer da liegt ein Rechen. */
  private track(game: GartenLogic, me: Runner): number {
    const { profile, rng } = this;
    let want = R.inner + 0.35;
    const here = Math.atan2(me.z, me.x);
    for (const rake of game.rakes) {
      const turn = Math.atan2(rake.z, rake.x) - here;
      const ahead = turn - Math.floor(turn / TURN) * TURN;
      if (ahead > 0.75) continue;
      this.senses.see(rake.id * 1000 + Math.floor(rake.liveAt * 10), game.clock.time);
      const known = rake.id * 1000 + Math.floor(rake.liveAt * 10);
      if (!this.senses.noticed(known, game.clock.time, true)) continue;
      const radius = Math.hypot(rake.x, rake.z);
      if (Math.abs(radius - want) < 1) want = radius + (radius > R.outer - 1.2 ? -1.1 : 1.1);
    }
    return want + gaussian(rng) * profile.aimNoise * 0.5;
  }
}

/** Gartenparcours für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const PARCOURS_BOT_ADAPTER = kitBotAdapter(GartenLogic, ParcoursBot, {
  apply: (game, slot, { stick, press }) => {
    if (stick) game.steer(slot, stick.x, stick.y);
    if (press?.includes('a')) game.hop(slot);
  },
});

const circle = (game: GartenLogic, slot: number) => {
  const me = game.runners.find((runner) => runner.slot === slot);
  const ahead = Math.atan2(me?.z ?? 0, me?.x ?? 1) + Math.PI / 2 + 0.15;
  return { x: Math.cos(ahead), y: Math.sin(ahead) };
};

export const PARCOURS_INTRUDERS = [
  kitIntruder<GartenLogic>('huepfer', 'Rennt innen und springt pausenlos', (game, slot) => ({
    stick: circle(game, slot),
    press: ['a'],
  })),
  kitIntruder<GartenLogic>('laeufer', 'Rennt innen und springt nie', (game, slot) => ({
    stick: circle(game, slot),
  })),
];
