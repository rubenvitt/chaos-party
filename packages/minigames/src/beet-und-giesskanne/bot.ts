/**
 * Bot für Beet und Gießkanne: pflanzt ein paar Keime nebeneinander, gießt sie von einer Stelle aus,
 * die möglichst viele erreicht, füllt am Teich nach und gießt Blüten ein zweites Mal. Hasen am
 * eigenen Beet verscheucht er, wenn er sie bemerkt. Schwache Bots gießen auch für wenige Keime.
 */
import {
  KitBot,
  distance,
  kitBotAdapter,
  kitIntruder,
  stickOnto,
  type BotAction,
  type Point,
} from '@chaos-party/minigame-kit';
import { ACKER, BEET_RULES, BeetLogic, PLANTABLE, POND, type Gardener } from './logic.ts';

interface Job {
  readonly at: Point;
  readonly press?: 'a' | 'b';
}

export class GiessBot extends KitBot<BeetLogic> {
  private job: Job | null = null;
  private keepUntil = 0;
  /** Zuletzt gedrückt: bis das ankommt, nicht noch einmal dasselbe planen. */
  private last: { readonly at: Point; readonly until: number } = { at: POND, until: 0 };

  act(game: BeetLogic): BotAction | null {
    const me = game.gardener(this.slot);
    const now = game.clock.time;
    if (!me || now < me.busyUntil || !this.looks()) return null;
    for (const rabbit of game.rabbits) this.senses.see(rabbit.id, now);
    if (!this.job || now >= this.keepUntil) {
      this.job = this.plan(game, me);
      this.keepUntil = now + 1.2;
      this.decisions++;
    }
    const { at, press } = this.job;
    const stick = stickOnto(me, at, this.profile, this.rng, BEET_RULES.speed);
    if (distance(me, at) > 0.32) {
      const rash = this.rng.next() < this.profile.falseStart * 0.05;
      return rash ? { stick, press: ['b'] } : { stick };
    }
    if (!press && me.can < BEET_RULES.can && distance(me, POND) < BEET_RULES.refillGap) {
      return { stick: { x: 0, y: 0 } };
    }
    this.job = null;
    if (!press || this.rng.next() < this.profile.lapse) return { stick };
    this.decisions++;
    this.last = { at, until: now + 0.35 };
    return { stick: { x: 0, y: 0 }, press: [press] };
  }

  private plan(game: BeetLogic, me: Gardener): Job {
    const now = game.clock.time;
    const sharp = this.rng.next() < this.profile.judgement;
    const left = game.clock.remainingS;
    const rabbit = game.rabbits.find((r) => !r.leaving && this.senses.noticed(r.id, now, true));
    if (rabbit && sharp) {
      const bed = game.largestBed();
      if (game.beds.at(bed[0] ?? -1) === this.slot && distance(me, rabbit) < 7)
        return { at: rabbit };
    }
    const pond = this.shore(me);
    if (me.can === 0) return { at: pond };
    // Beste Stelle zum Gießen: eigene durstige Felder in Reichweite, ohne fremde mitzugießen.
    let best: Job = { at: pond };
    let bestValue = 0;
    const own = game.beds.owners;
    // Was ein Guss auf jedem Feld brächte: von den durstigen Pflanzen aus verteilt.
    const gains = new Map<number, { gain: number; count: number }>();
    for (const [cell, stage] of game.stages.entries()) {
      if (stage === 0 || stage === 3 || game.growAt[cell] !== null) continue;
      const mine = own[cell] === this.slot;
      const { x, z } = ACKER.center(cell);
      for (const spot of ACKER.within(x, z, BEET_RULES.pourRadius)) {
        const entry = gains.get(spot) ?? { gain: 0, count: 0 };
        entry.gain += (stage === 1 ? 1 : 1.6) * (mine ? 1 : -1);
        if (mine) entry.count++;
        gains.set(spot, entry);
      }
    }
    for (let cell = 0; cell < ACKER.size; cell++) {
      if (!PLANTABLE[cell]) continue;
      const at = ACKER.center(cell);
      if (now < this.last.until && distance(at, this.last.at) < 0.1) continue;
      const way = distance(me, at) / BEET_RULES.speed + 0.4;
      if (left < way) continue;
      const { gain, count } = gains.get(cell) ?? { gain: 0, count: 0 };
      const worthIt = count >= (sharp ? 3 : 2) && left > way + BEET_RULES.growS;
      if (worthIt && gain / way > bestValue) {
        [best, bestValue] = [{ at, press: 'b' }, gain / way];
      }
      if (own[cell] !== 0 || left < way + BEET_RULES.growS + 1) continue;
      // Keime neben eigene durstige setzen, damit ein Guss für alle reicht.
      const mates = ACKER.neighbors(cell).filter(
        (n) => own[n] === this.slot && game.growAt[n] === null,
      ).length;
      const worth =
        ((sharp ? 0.6 : 0.8) + mates * (sharp ? 0.35 : 0.1) + this.rng.next() * 0.15) / (way + 0.1);
      if (worth > bestValue) [best, bestValue] = [{ at, press: 'a' }, worth];
    }
    return best;
  }

  /** Nächste Stelle am Teich. */
  private shore(me: Gardener): Point {
    const angle = Math.atan2(me.z - POND.z, me.x - POND.x);
    const radius = BEET_RULES.pondRadius + 0.6;
    return { x: POND.x + Math.cos(angle) * radius, z: POND.z + Math.sin(angle) * radius };
  }
}

export const GIESS_BOT_ADAPTER = kitBotAdapter(BeetLogic, GiessBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('a')) game.plant(slot);
    if (action.press?.includes('b')) game.pour(slot);
  },
});

export const GIESS_INTRUDERS = [
  // Pflanzt nur und gießt nie.
  kitIntruder<BeetLogic>('pflanzer', 'Pflanzt nur', (game, _slot, normal) => {
    const action = normal.act(game);
    return { ...action, press: ['a'] };
  }),
];
