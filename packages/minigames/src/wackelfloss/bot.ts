/**
 * Bot für Wackelfloß: holt den nächsten Fisch, hält sich dabei von der tiefen Kante fern und
 * krallt sich fest, bevor ein bemerkter Baumstamm einschlägt. Den Moment schätzt er mit dem
 * Taktfehler seines Profils; wer zu früh zupackt, verpasst Fische oder verliert den Halt.
 */
import {
  KitBot,
  distance,
  gaussian,
  isOut,
  kitBotAdapter,
  kitIntruder,
  stickTo,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { FLOSS_RULES as R, FlossLogic, type Rafter } from './logic.ts';

export class FlossBot extends KitBot<FlossLogic> {
  private plan = { serial: 0, gripAt: Infinity };

  act(game: FlossLogic): BotAction | null {
    const me = game.rafter(this.slot);
    const now = game.clock.time;
    if (!me || isOut(me)) return null;
    const { log } = game;
    if (log && this.plan.serial !== log.serial) {
      const { timingSdMs, awareness, lapse } = this.profile;
      const misses = this.rng.next() > awareness || this.rng.next() < lapse;
      const slip = (gaussian(this.rng) * timingSdMs * 2.5) / 1000;
      const lead = 0.25 + timingSdMs / 250;
      this.plan = { serial: log.serial, gripAt: misses ? Infinity : log.hitAt - lead + slip };
    }
    if (me.gripAt !== null) return log ? null : { release: ['a'] };
    if (log && now >= this.plan.gripAt) return { hold: ['a'] };
    if (!this.looks()) return null;
    this.decisions++;
    return { stick: this.walk(game, me, now) };
  }

  private walk(game: FlossLogic, me: Rafter, now: number) {
    const { tilt, fish } = game;
    const edge = Math.max((me.x * tilt.x) / R.halfX, 0) + Math.max((me.z * tilt.z) / R.halfZ, 0);
    const near = Math.max(Math.abs(me.x) / R.halfX, Math.abs(me.z) / R.halfZ);
    const wary = this.rng.next() < this.profile.awareness;
    if (wary && (edge > 0.35 || near > 0.82)) {
      return stickTo(me, { x: -tilt.x, z: -tilt.z }, this.profile, this.rng);
    }
    const seen = fish.filter((one) => {
      this.senses.see(one.id, one.bornAt);
      return this.senses.noticed(one.id, now);
    });
    const worth = (one: { x: number; z: number }) => {
      const away = distance(me, one);
      const rival = game.rafters.some((o) => o !== me && !isOut(o) && distance(o, one) < away);
      return away * (rival ? 2.2 : 1);
    };
    seen.sort((a, b) => worth(a) - worth(b));
    const smart = this.rng.next() < this.profile.judgement;
    const pick = seen[smart ? 0 : Math.floor(this.rng.next() * seen.length)];
    // Ohne Fisch: Gegengewicht spielen, die hohe Seite ist die sichere.
    const to = pick ?? { x: -tilt.x * 2, z: -tilt.z * 1.5 };
    return stickTo(me, to, this.profile, this.rng, 0.25);
  }
}

/** Wackelfloß für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const FLOSS_BOT_ADAPTER = kitBotAdapter(FlossLogic, FlossBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.hold?.includes('a')) game.grip(slot, true);
    if (action.press?.includes('a')) {
      game.grip(slot, true);
      game.grip(slot, false);
    }
    if (action.release?.includes('a')) game.grip(slot, false);
  },
});

/** Störer: hängt immer am Deck bzw. rennt nur in andere hinein. */
export const FLOSS_INTRUDERS = [
  kitIntruder<FlossLogic>('klammer', 'Klammeraffe (krallt sich immer fest)', () => ({
    hold: ['a'],
  })),
  kitIntruder<FlossLogic>('raufbold', 'Raufbold (rennt nur in andere)', (game, slot) => {
    const me = game.rafter(slot);
    const prey = game.rafters
      .filter((who) => who !== me && !isOut(who))
      .sort((a, b) => (me ? distance(a, me) - distance(b, me) : 0))[0];
    if (!me || !prey) return null;
    const gap = Math.max(0.1, distance(me, prey));
    return { stick: { x: (prey.x - me.x) / gap, y: (prey.z - me.z) / gap } };
  }),
];
