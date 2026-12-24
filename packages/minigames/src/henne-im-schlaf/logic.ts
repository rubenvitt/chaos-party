/**
 * Logik von Henne im Schlaf (rein, MG-106): Der Lärm aller Schritte hebt die Unruhe der Henne. Ist
 * sie voll, blinzelt die Henne und schaut sich um. Wer sich dann außerhalb seines Nests bewegt,
 * verliert alles, was er trägt. Schleichen (Stick halb) ist leise, Eier klappern.
 */
import {
  createWalker,
  distance,
  isStunned,
  MatchRules,
  polar,
  resolveBumps,
  RiskBank,
  setWalkerStick,
  stepWalker,
  stunWalker,
  type Bounds,
  type HighlightRule,
  type Point,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const HENNE_RULES = {
  radius: 5.5,
  nestAt: 4.75,
  nestReach: 1.1,
  henRadius: 1.15,
  /** So nah muss man an der Henne sein, um ein Ei zu nehmen. */
  reach: 2.15,
  takeS: 0.5,
  /** So viel zu früh gedrückt gilt noch (langsame Leitung). */
  eagerS: 0.2,
  maxEggs: 4,
  /** So oft ist ein Ei golden, und so viel bringt es zusätzlich nach Hause. */
  goldShare: 0.18,
  gold: 6,
  speed: 4,
  /** Jedes Ei macht langsamer. */
  carry: 0.08,
  /** Unruhe: Grundwert je Sekunde und Zuschlag je lautem Schritt, plus Klappern je Ei. */
  restless: 0.045,
  noise: 0.4,
  clatter: 0.3,
  take: 0.05,
  blinkS: 0.8,
  /** So oft macht sie nach dem Blinzeln doch nur die Augen wieder zu. */
  falseAlarm: 0.25,
  awakeS: [1.3, 2.1],
  /** Bewegung unter diesem Stick-Ausschlag bleibt unbemerkt; Schrecksekunde nach dem Aufwachen. */
  still: 0.18,
  graceS: 0.28,
  peckS: 2.5,
  /** Wer so viel lauter war als der Nächste, den pickt sie auch, wenn er stillsteht. */
  loudest: 1.4,
  finaleS: 13,
} as const;
const R = HENNE_RULES;

const FIELD: Bounds = { kind: 'circle', radius: R.radius };
const BUMP = { bodyRadius: 0.42, knockback: 0, stunS: 0 };

/** So viel zählt eine Fuhre: 1, 3, 6 oder 10. */
export const fuhre = (eggs: number) => (eggs * (eggs + 1)) / 2;

export type HenState = 'schlaf' | 'blinzeln' | 'wach';

export interface Thief extends WalkerState {
  readonly slot: Slot;
  readonly nest: Point;
  waitUntil: number;
  /** Goldene Eier in der Hand. */
  gold: number;
  eager: boolean;
  /** Lärm seit dem letzten Einschlafen. */
  noise: number;
  /** Erwischt bis (Anzeige). */
  peckedUntil: number;
}

export type HenneEvent =
  | { readonly type: 'miss'; readonly thief: Thief }
  | { readonly type: 'take'; readonly thief: Thief; readonly gold: boolean }
  | { readonly type: 'home'; readonly thief: Thief; readonly eggs: number; readonly points: number }
  | { readonly type: 'peck'; readonly thief: Thief; readonly eggs: number }
  | { readonly type: 'blink' | 'wake' | 'sleep' };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'pick', min: 2, text: (name, n) => `${name} wird ${n}× gepickt.` },
  {
    kind: 'top',
    stat: 'eier',
    min: 6,
    text: (name, n) => `${name} trägt ${n} Eier nach Hause.`,
  },
  { kind: 'top', stat: 'voll', min: 1, text: (name) => `${name} schafft vier Eier auf einmal.` },
];

export class HenneLogic extends MatchRules<'pick' | 'eier' | 'voll'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly thieves: Thief[];
  readonly bank: RiskBank;
  hen: HenState = 'schlaf';
  /** 0 = tiefer Schlaf, 1 = sie blinzelt. */
  unrest = 0;
  /** Seit wann der aktuelle Zustand gilt. */
  since = 0;
  /** Seit wann sie sich rührt (Beginn des Blinzelns). */
  stirredAt = 0;
  private until = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, R.finaleS);
    this.bank = new RiskBank(slots);
    this.thieves = slots.map((slot, index) => {
      const angle = Math.PI * (slots.length === 2 ? index + 1 : (index * 2) / slots.length - 0.5);
      const nest = polar(angle, R.nestAt);
      const walker = createWalker(nest.x, nest.z, Math.atan2(-nest.x, -nest.z));
      return {
        slot,
        nest,
        ...walker,
        waitUntil: 0,
        gold: 0,
        eager: false,
        noise: 0,
        peckedUntil: 0,
      };
    });
  }

  thief(slot: Slot): Thief | undefined {
    return this.thieves.find((thief) => thief.slot === slot);
  }

  eggs(slot: Slot): number {
    return this.bank.pot(slot);
  }

  atHome(thief: Thief): boolean {
    return distance(thief, thief.nest) <= R.nestReach;
  }

  atHen(thief: Thief): boolean {
    return Math.hypot(thief.x, thief.z) <= R.reach;
  }

  setStick(slot: Slot, x: number, y: number): void {
    const thief = this.thief(slot);
    if (thief) setWalkerStick(thief, x, y);
  }

  take(slot: Slot): HenneEvent | null {
    const thief = this.thief(slot);
    const now = this.clock.time;
    if (!thief || this.finished || isStunned(thief, now)) return null;
    if (now < thief.waitUntil) {
      thief.eager ||= thief.waitUntil - now <= R.eagerS;
      return null;
    }
    thief.eager = false;
    thief.waitUntil = now + R.takeS;
    if (!this.atHen(thief) || this.eggs(slot) >= R.maxEggs) return { type: 'miss', thief };
    if (this.hen === 'wach') {
      this.unrest = 1;
      return this.peck(thief, now);
    }
    const gold = this.rng.next() < R.goldShare;
    if (gold) thief.gold++;
    this.bank.add(slot, 1);
    this.unrest += R.take;
    thief.noise += R.take;
    return { type: 'take', thief, gold };
  }

  step(dt: number): HenneEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: HenneEvent[] = [];
    let noise = 0;
    for (const thief of this.thieves) {
      const { slot } = thief;
      if (thief.eager && now >= thief.waitUntil) {
        const event = this.take(slot);
        if (event) events.push(event);
      }
      const load = this.eggs(slot);
      const speed = R.speed * (1 - load * R.carry);
      stepWalker(thief, dt, now, { speed, dashFactor: 1, dashS: 0, dashCooldownS: 0 }, FIELD);
      const push = this.push(thief, now);
      const own = push ** 3 * (R.noise + load * R.clatter * 0.5) * dt;
      if (this.hen === 'schlaf') thief.noise += own;
      noise += own;
    }
    resolveBumps(this.thieves, now, BUMP, FIELD);
    for (const thief of this.thieves) {
      this.keepOff(thief);
      if (this.eggs(thief.slot) > 0 && this.atHome(thief)) events.push(this.deliver(thief));
    }
    this.brood(now, dt, noise, events);
    return events;
  }

  /** Wer die Henne mit Abstand am meisten stört, sonst `null`. */
  get loudest(): Thief | null {
    const [first, second] = [...this.thieves].sort((a, b) => b.noise - a.noise);
    if (!first || first.noise < 0.1) return null;
    return first.noise >= (second?.noise ?? 0) * R.loudest ? first : null;
  }

  /** Wie kräftig jemand läuft, 0–1. */
  push(thief: Thief, now = this.clock.time): number {
    return isStunned(thief, now) ? 0 : Math.min(1, Math.hypot(thief.stickX, thief.stickY));
  }

  private brood(now: number, dt: number, noise: number, events: HenneEvent[]): void {
    if (this.hen === 'schlaf') {
      this.unrest += R.restless * dt + noise;
      if (this.unrest < 1) return;
      this.turn('blinzeln', now, R.blinkS);
      this.stirredAt = now;
      events.push({ type: 'blink' });
      return;
    }
    if (this.hen === 'wach' && now >= this.since + R.graceS) {
      for (const thief of this.thieves) {
        if (this.atHome(thief) || this.push(thief, now) <= R.still) continue;
        events.push(this.peck(thief, now));
      }
    }
    if (now < this.until) return;
    if (this.hen === 'blinzeln' && this.rng.next() >= R.falseAlarm) {
      const [min, max] = R.awakeS;
      this.turn('wach', now, min + this.rng.next() * (max - min));
      events.push({ type: 'wake' });
      const loud = this.loudest;
      if (loud) events.push(this.peck(loud, now));
      return;
    }
    for (const thief of this.thieves) thief.noise = 0;
    this.unrest = this.rng.next() * 0.25;
    this.turn('schlaf', now, 0);
    events.push({ type: 'sleep' });
  }

  private turn(hen: HenState, now: number, seconds: number): void {
    this.hen = hen;
    this.since = now;
    this.until = now + seconds;
  }

  private peck(thief: Thief, now: number): HenneEvent {
    const eggs = this.bank.bust(thief.slot);
    thief.gold = 0;
    stunWalker(thief, now, R.peckS);
    thief.eager = false;
    thief.peckedUntil = now + R.peckS;
    this.tally.count(thief.slot, 'pick');
    return { type: 'peck', thief, eggs };
  }

  private deliver(thief: Thief): HenneEvent {
    const { slot } = thief;
    const eggs = this.bank.bank(slot);
    const points = (fuhre(eggs) + thief.gold * R.gold) * (this.clock.finale ? 2 : 1);
    thief.gold = 0;
    this.board.add(slot, points);
    this.tally.count(slot, 'eier', eggs);
    if (eggs === R.maxEggs) this.tally.count(slot, 'voll');
    return { type: 'home', thief, eggs, points };
  }

  /** Auf der Henne kann niemand stehen. */
  private keepOff(thief: Thief): void {
    const gap = Math.hypot(thief.x, thief.z);
    const min = R.henRadius + 0.35;
    if (gap >= min) return;
    const away = gap < 1e-6 ? { x: 1, z: 0 } : { x: thief.x / gap, z: thief.z / gap };
    thief.x = away.x * min;
    thief.z = away.z * min;
  }
}
