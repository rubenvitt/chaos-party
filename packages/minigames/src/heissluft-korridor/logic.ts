/**
 * Logik von Heißluft-Korridor (rein, MG-058): Der Brenner hebt den Ballon träge, ohne ihn sinkt er.
 * Der Korridor wandert für alle gleich. Angekündigte Böen drücken alle in eine Richtung, Vögel
 * fliegen auf einer Höhe von links nach rechts durch und erschrecken, wen sie treffen.
 */
import { MatchRules, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const HEISSLUFT_RULES = {
  /** Höhe des Himmels (m) und Abstand der Ballons nebeneinander. */
  top: 9,
  laneM: 2.9,
  /** Auftrieb und Absinken (m/s²), Luftwiderstand (1/s). */
  lift: 6.4,
  fall: 5,
  drag: 1.3,
  /** Halbe Höhe des Korridors am Anfang und am Ende; die Mitte ist der innere Anteil. */
  half: [1.5, 1.05],
  core: 0.45,
  /** Punkte je Sekunde im Korridor, in der Mitte doppelt. */
  perS: 3,
  /** Tempo, mit dem der Korridor wandert (m/s, von bis), und sein Spielraum. */
  drift: [0.5, 1.3],
  margin: 1.6,
  gustEveryS: [6, 9],
  gustNoticeS: 1.1,
  gustS: 0.8,
  gust: 7,
  birdEveryS: [3.6, 5.6],
  birdSpeed: 4.2,
  birdHalf: 0.75,
  birdCost: 9,
  /** Nach dem Schreck bleibt der Brenner so lange aus. */
  scareS: 0.7,
} as const;

export interface Balloon {
  readonly slot: Slot;
  readonly x: number;
  y: number;
  vy: number;
  burning: boolean;
  scaredUntil: number;
  miles: number;
}

export interface Bird {
  readonly id: number;
  readonly y: number;
  x: number;
}

export interface Gust {
  readonly way: 1 | -1;
  readonly from: number;
  readonly until: number;
}

export interface LuftEvent {
  readonly type: 'gust' | 'bird' | 'scare';
  readonly slot?: Slot;
}

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'mitte', min: 6, text: (name, n) => `${name} fährt ${n} s genau mittig.` },
  { kind: 'top', stat: 'vogel', min: 2, text: (name, n) => `${name} erschreckt ${n} Vögel.` },
];

export class HeissluftLogic extends MatchRules<'mitte' | 'vogel'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly balloons: Balloon[];
  birds: Bird[] = [];
  gust: Gust;
  /** Mitte des Korridors und wohin er gerade wandert. */
  middle: number = HEISSLUFT_RULES.top / 2;
  private goal = 5;
  private pace = 0.6;
  private birdAt = 4;
  private serial = 0;
  private announced = false;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.balloons = slots.map((slot, index) => {
      const x = (index - (slots.length - 1) / 2) * HEISSLUFT_RULES.laneM;
      return { slot, x, y: 3.6, vy: 0, burning: false, scaredUntil: 0, miles: 0 };
    });
    this.gust = this.planGust(0);
  }

  balloon(slot: Slot): Balloon | undefined {
    return this.balloons.find((balloon) => balloon.slot === slot);
  }

  /** Halbe Höhe des Korridors, wird im Lauf des Spiels enger. */
  get half(): number {
    const [wide, tight] = HEISSLUFT_RULES.half;
    return wide + (tight - wide) * this.clock.progress;
  }

  burn(slot: Slot, on: boolean): null {
    const me = this.balloon(slot);
    if (me) me.burning = on;
    return null;
  }

  step(dt: number): LuftEvent[] {
    if (this.finished) return [];
    const R = HEISSLUFT_RULES;
    const events: LuftEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    this.wander(dt);
    if (!this.announced && now >= this.gust.from - R.gustNoticeS) {
      this.announced = true;
      events.push({ type: 'gust' });
    }
    if (now >= this.gust.until) this.gust = this.planGust(now);
    if (now >= this.birdAt) {
      this.birdAt = now + this.between(R.birdEveryS);
      // Vögel kreuzen meist dort, wo gerade alle hinwollen.
      const y = this.middle + (this.rng.next() * 2 - 1) * this.half;
      this.birds.push({ id: this.serial++, y, x: -9 });
      events.push({ type: 'bird' });
    }
    for (const bird of this.birds) bird.x += R.birdSpeed * dt;
    this.birds = this.birds.filter(({ x }) => x < 9.5);
    for (const me of this.balloons)
      if (this.fly(me, now, dt)) events.push({ type: 'scare', slot: me.slot });
    return events;
  }

  private fly(me: Balloon, now: number, dt: number): boolean {
    const R = HEISSLUFT_RULES;
    const { gust } = this;
    const lift = me.burning && now >= me.scaredUntil ? R.lift : -R.fall;
    const wind = now >= gust.from && now < gust.until ? gust.way * R.gust : 0;
    me.vy += (lift + wind - me.vy * R.drag) * dt;
    me.y += me.vy * dt;
    if (me.y < 0 || me.y > R.top) {
      me.y = Math.max(0, Math.min(R.top, me.y));
      me.vy *= -0.2;
    }
    const off = Math.abs(me.y - this.middle);
    if (off <= this.half) {
      const core = off <= this.half * R.core;
      me.miles += R.perS * (core ? 2 : 1) * dt;
      if (core) this.tally.count(me.slot, 'mitte', dt);
    }
    const bird = this.birds.find(({ x, y }) => {
      return Math.abs(x - me.x) < 0.6 && Math.abs(y - me.y) < R.birdHalf;
    });
    const hit = bird !== undefined && now >= me.scaredUntil + 0.6;
    if (hit) {
      me.scaredUntil = now + R.scareS;
      me.miles = Math.max(0, me.miles - R.birdCost);
      this.tally.count(me.slot, 'vogel');
    }
    this.board.set(me.slot, Math.floor(me.miles));
    return hit;
  }

  private wander(dt: number): void {
    const { margin, top, drift } = HEISSLUFT_RULES;
    const left = this.goal - this.middle;
    if (Math.abs(left) < 0.1) {
      this.goal = margin + this.rng.next() * (top - margin * 2);
      this.pace = this.between(drift) * (0.8 + this.clock.progress * 0.5);
    }
    this.middle += Math.sign(left) * Math.min(Math.abs(left), this.pace * dt);
  }

  private planGust(now: number): Gust {
    const { gustEveryS, gustS } = HEISSLUFT_RULES;
    const from = now + this.between(gustEveryS);
    this.announced = false;
    return { way: this.rng.next() < 0.5 ? 1 : -1, from, until: from + gustS };
  }

  private between([low, high]: readonly [number, number]): number {
    return low + this.rng.next() * (high - low);
  }

  protected override facts() {
    return { mitte: (slot: Slot) => Math.round(this.tally.get(slot, 'mitte')) };
  }
}
