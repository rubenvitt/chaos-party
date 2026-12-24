/**
 * Logik von Tortenschleuder (rein, MG-020): Alle stehen fest im Kreis um den Roboter. Er dreht
 * sich zu jemandem und wirft. Mit gehobenem Deckel (A halten) prallt die Torte dorthin ab, wohin
 * der Stick zeigt, und kann dort wieder abprallen. Jeder Abpraller kostet den Deckel eine Delle,
 * außer er kam im letzten Moment. Ohne Deckel klatscht es ins Gesicht.
 */
import {
  MatchRules,
  polar,
  stunWalker,
  isStunned,
  createWalker,
  setWalkerStick,
  type HighlightRule,
  type Point,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const TORTEN_RULES = {
  ring: 4.4,
  lidHolds: 3,
  /** Neuer Deckel nach dem Zerbeulen. */
  newLidS: 3,
  /** So kurz vor dem Einschlag gehoben zählt als „letzter Moment“; davor muss er unten gewesen sein. */
  perfectS: 0.28,
  restS: 0.45,
  /** Ein kurzer Tipp hält den Deckel mindestens so lange oben. */
  tapS: 0.22,
  aimS: 0.75,
  everyS: [1.25, 0.8],
  finaleEveryS: 0.5,
  flightS: 1,
  bounceS: 0.95,
  /** Jeder weitere Abpraller derselben Torte fliegt schneller. */
  bounceFactor: 0.9,
  maxBounces: 5,
  blockPoints: 1,
  perfectPoints: 2,
  hitPoints: 3,
  facePoints: 2,
  blindS: 0.9,
  finaleS: 9,
} as const;

export interface Guest extends WalkerState {
  readonly slot: Slot;
  /** Platz im Kreis (Radiant). */
  readonly angle: number;
  holding: boolean;
  liftedAt: number;
  droppedAt: number;
  /** Wie viele Torten der Deckel noch aushält; 0 = kaputt. */
  lid: number;
  lidAt: number;
}

export interface Cake {
  readonly id: number;
  readonly from: Point;
  readonly to: Guest;
  /** Wer sie zuletzt abprallen ließ (`null` = Roboter). */
  readonly by: Slot | null;
  readonly bounces: number;
  readonly thrownAt: number;
  readonly landsAt: number;
}

export type TortenEvent =
  | { readonly type: 'aim'; readonly to: Guest }
  | { readonly type: 'throw'; readonly cake: Cake }
  | { readonly type: 'block'; readonly who: Guest; readonly perfect: boolean; readonly cake: Cake }
  | { readonly type: 'face'; readonly who: Guest; readonly cake: Cake }
  | { readonly type: 'broken'; readonly who: Guest }
  | { readonly type: 'lift' | 'finale' };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'volltreffer', min: 2, text: (name, n) => `${name} verteilt ${n} Torten.` },
  { kind: 'top', stat: 'gesicht', min: 3, text: (name, n) => `${name}: ${n}× Torte im Gesicht.` },
  { kind: 'top', stat: 'perfekt', min: 3, text: (name) => `${name} hat das beste Deckel-Timing.` },
];

export class TortenLogic extends MatchRules<'volltreffer' | 'gesicht' | 'perfekt'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly guests: Guest[];
  readonly cakes: Cake[] = [];
  /** Auf wen der Roboter gerade zielt und wann er wirft. */
  target: Guest | null = null;
  throwAt = 0;
  private nextAimAt = 0.6;
  private last: Guest | null = null;
  private nextId = 1;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, TORTEN_RULES.finaleS);
    this.guests = slots.map((slot, index) => {
      // Vorn (zur Kamera) ist Platz 1, dann im Kreis; bei vier stehen sie über Kreuz.
      const turn = slots.length === 2 ? 0 : slots.length === 3 ? Math.PI / 6 : Math.PI / 4;
      const angle = turn + (index / slots.length) * Math.PI * 2;
      const { x, z } = polar(angle, TORTEN_RULES.ring);
      const lid = { holding: false, liftedAt: -9, droppedAt: -9, lid: TORTEN_RULES.lidHolds };
      return { slot, angle, ...createWalker(x, z, Math.atan2(-x, -z)), ...lid, lidAt: 0 };
    });
  }

  guest(slot: Slot): Guest | undefined {
    return this.guests.find((who) => who.slot === slot);
  }

  setStick(slot: Slot, x: number, y: number): void {
    const who = this.guest(slot);
    if (who) setWalkerStick(who, x, y);
  }

  /** Ist der Deckel oben (gehalten oder gerade angetippt)? */
  isUp(who: Guest): boolean {
    const now = this.clock.time;
    if (who.lid <= 0 || isStunned(who, now)) return false;
    return who.holding || now < who.liftedAt + TORTEN_RULES.tapS;
  }

  lift(slot: Slot): TortenEvent | null {
    const who = this.guest(slot);
    const now = this.clock.time;
    if (!who || who.holding) return null;
    const wasUp = this.isUp(who);
    who.holding = true;
    if (who.lid <= 0 || isStunned(who, now) || wasUp) return null;
    who.liftedAt = now;
    return { type: 'lift' };
  }

  lower(slot: Slot): void {
    const who = this.guest(slot);
    if (!who?.holding) return;
    who.holding = false;
    who.droppedAt = Math.max(this.clock.time, who.liftedAt + TORTEN_RULES.tapS);
  }

  /** Wohin ein Abpraller von `who` fliegt: die Figur, zu der der Stick am ehesten zeigt. */
  aimOf(who: Guest): Guest {
    const others = this.guests.filter((other) => other !== who);
    const next = this.guests[(this.guests.indexOf(who) + 1) % this.guests.length] ?? who;
    if (Math.hypot(who.stickX, who.stickY) < 0.3) return next;
    const match = (other: Guest) => {
      const [dx, dz] = [other.x - who.x, other.z - who.z];
      return (dx * who.stickX + dz * who.stickY) / Math.hypot(dx, dz);
    };
    return others.sort((a, b) => match(b) - match(a))[0] ?? next;
  }

  step(dt: number): TortenEvent[] {
    if (this.finished) return [];
    const { clock } = this;
    const events: TortenEvent[] = [];
    if (clock.tick(dt).finaleStarted) events.push({ type: 'finale' });
    const now = clock.time;
    for (const who of this.guests) {
      if (who.lid > 0 || now < who.lidAt) continue;
      who.lid = TORTEN_RULES.lidHolds;
      who.liftedAt = who.holding ? now - 1 : -9;
    }
    this.robot(now, events);
    for (const cake of [...this.cakes]) if (now >= cake.landsAt) this.land(cake, now, events);
    return events;
  }

  private robot(now: number, events: TortenEvent[]): void {
    const { aimS, everyS, finaleEveryS, flightS } = TORTEN_RULES;
    const { clock, rng } = this;
    if (this.target && now >= this.throwAt) {
      events.push(this.toss({ x: 0, z: 0 }, this.target, null, 0, flightS));
      this.target = null;
    }
    if (this.target || now < this.nextAimAt || !clock.fitsBeforeEnd(aimS + flightS)) return;
    const gap = everyS[0] + (everyS[1] - everyS[0]) * clock.progress;
    this.nextAimAt = now + (clock.finale ? finaleEveryS : gap);
    // Nie zweimal hintereinander dieselbe Person.
    const open = this.guests.filter((who) => who !== this.last);
    this.target = this.last = open[Math.floor(rng.next() * open.length)] ?? null;
    this.throwAt = now + (clock.finale ? aimS * 0.6 : aimS);
    if (this.target) events.push({ type: 'aim', to: this.target });
  }

  private toss(from: Point, to: Guest, by: Slot | null, bounces: number, s: number): TortenEvent {
    const now = this.clock.time;
    const at = { x: from.x, z: from.z };
    const cake = { id: this.nextId++, from: at, to, by, bounces, thrownAt: now, landsAt: now + s };
    this.cakes.push(cake);
    return { type: 'throw', cake };
  }

  private land(cake: Cake, now: number, events: TortenEvent[]): void {
    const { perfectS, restS, bounceS, bounceFactor, maxBounces } = TORTEN_RULES;
    const { perfectPoints, blockPoints, hitPoints, facePoints, blindS, newLidS } = TORTEN_RULES;
    const who = cake.to;
    this.cakes.splice(this.cakes.indexOf(cake), 1);
    if (!this.isUp(who)) {
      if (cake.by !== null && cake.by !== who.slot) {
        this.board.add(cake.by, hitPoints);
        this.tally.count(cake.by, 'volltreffer');
      }
      this.board.add(who.slot, -facePoints);
      this.tally.count(who.slot, 'gesicht');
      stunWalker(who, now, blindS);
      events.push({ type: 'face', who, cake });
      return;
    }
    const perfect = now - who.liftedAt <= perfectS && who.liftedAt - who.droppedAt >= restS;
    this.board.add(who.slot, perfect ? perfectPoints : blockPoints);
    if (perfect) this.tally.count(who.slot, 'perfekt');
    else who.lid--;
    events.push({ type: 'block', who, perfect, cake });
    if (who.lid <= 0) {
      who.lidAt = now + newLidS;
      events.push({ type: 'broken', who });
    }
    if (cake.bounces >= maxBounces) return;
    const flight = bounceS * bounceFactor ** cake.bounces;
    events.push(this.toss(who, this.aimOf(who), who.slot, cake.bounces + 1, flight));
  }
}
