/**
 * Logik von Drachensteigen (rein, MG-138): Jeder Drachen will umkippen (umgekehrtes Pendel), der
 * Stick hält dagegen. Gerade steigt er, schief treibt er zur Seite und sinkt, weit oben zerrt der
 * Wind stärker. Angekündigte Böen drücken alle in eine Richtung. Punkte gibt es laufend nach der
 * Reihenfolge der Höhen.
 */
import { MatchRules, arenaLayout, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const KITE_RULES = {
  halfX: 7.4,
  minY: 1.6,
  maxY: 9.2,
  /** Umkippen (1/s²), Dämpfung (1/s) und Kraft des Sticks (rad/s²). */
  topple: 1.2,
  damping: 4,
  control: 7.5,
  /** Mehr Zerren je Höhe (Anteil bei `maxY`). */
  highPull: 1.1,
  flutter: 1.5,
  /** Seitwärts je Neigung (m/s) und Steigen bzw. Sinken (m/s). */
  drift: 4.2,
  climb: 1.9,
  /** So viel Wackeln bleibt ohne Folgen, und bis zu diesem Anteil der Höhe trägt der Wind allein. */
  forgive: 2,
  windShare: 0.62,
  /** Aufwind: eine Säule, die eine Weile stehen bleibt und dann woanders aufsteigt. */
  thermal: { halfX: 1.25, s: 6, pauseS: 1.2 },
  follow: 0.55,
  sink: 3.4,
  /** Ab dieser Neigung (rad) sinkt er, ab `crash` trudelt er ab. */
  level: 0.42,
  crash: 1.1,
  crashS: 1.2,
  tangle: { reach: 1.05, s: 1.2, drop: 1.7, free: 1.6 },
  gust: { firstS: 5, everyS: 6.5, warnS: 1, s: 0.9, push: 4.6 },
  /** Punkte je Sekunde nach Platz in der Höhe. */
  perRank: [5, 3, 2, 1],
  /** Darunter steht der Drachen noch auf der Wiese und zählt nicht. */
  countsY: 2.3,
} as const;

const R = KITE_RULES;
export const MEADOW = arenaLayout({ form: 'eckig', halfX: R.halfX, halfZ: 2.2 });

export interface Kite {
  readonly slot: Slot;
  /** Wo der Spieler mit der Leine steht. */
  readonly home: number;
  x: number;
  y: number;
  /** Neigung (rad, positiv = nach rechts gekippt). */
  tilt: number;
  spin: number;
  stick: number;
  /** Trudelt bzw. verheddert bis dahin. */
  fallUntil: number;
  tangledUntil: number;
  freeUntil: number;
  points: number;
  /** Eigenes Flattern im Wind. */
  readonly phase: number;
}

export interface Gust {
  readonly way: 1 | -1;
  readonly at: number;
  blows: boolean;
}

export interface Thermal {
  readonly x: number;
  readonly from: number;
  readonly until: number;
}

export type KiteEvent =
  | { readonly type: 'thermal'; readonly x: number }
  | { readonly type: 'warn' | 'gust'; readonly way: 1 | -1 }
  | { readonly type: 'crash'; readonly slot: Slot }
  | {
      readonly type: 'tangle';
      readonly a: Slot;
      readonly b: Slot;
      readonly x: number;
      readonly y: number;
    }
  | { readonly type: 'lead'; readonly slot: Slot };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'knoten', min: 2, text: (n, c) => `${n} verheddert sich ${c}×.` },
  { kind: 'top', stat: 'sturz', min: 2, text: (n, c) => `${n} trudelt ${c}× in die Wiese.` },
];

export class KiteLogic extends MatchRules<'knoten' | 'sturz'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly kites: Kite[];
  /** Angekündigte oder laufende Böe. */
  gust: Gust | null = null;
  top: Slot | null = null;
  thermal: Thermal | null = null;
  private nextThermalAt = 3;
  private nextGustAt: number;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.nextGustAt = R.gust.firstS + rng.next() * 2;
    const step = slots.length > 1 ? (R.halfX * 1.5) / (slots.length - 1) : 0;
    this.kites = slots.map((slot, index) => {
      const home = (index - (slots.length - 1) / 2) * step;
      return {
        ...{ slot, home, x: home, y: R.minY, tilt: 0, spin: 0, stick: 0, points: 0 },
        ...{ fallUntil: 0, tangledUntil: 0, freeUntil: 0, phase: rng.next() * 20 },
      };
    });
  }

  kite(slot: Slot): Kite | undefined {
    return this.kites.find((kite) => kite.slot === slot);
  }

  steer(slot: Slot, x: number): void {
    const kite = this.kite(slot);
    if (kite) kite.stick = Math.max(-1, Math.min(1, x));
  }

  falling(kite: Kite): boolean {
    return this.clock.time < Math.max(kite.fallUntil, kite.tangledUntil);
  }

  step(dt: number): KiteEvent[] {
    if (this.finished) return [];
    const events: KiteEvent[] = [];
    this.clock.tick(dt);
    const wind = this.blow(events);
    this.rise(events);
    for (const kite of this.kites) this.fly(kite, wind, dt, events);
    this.tangle(events);
    this.score(dt, events);
    return events;
  }

  /** Kommt, weht und geht: liefert den Druck der Böe in diesem Schritt. */
  private blow(events: KiteEvent[]): number {
    const now = this.clock.time;
    if (!this.gust && now >= this.nextGustAt - R.gust.warnS) {
      const way = this.rng.next() < 0.5 ? 1 : -1;
      this.gust = { way, at: this.nextGustAt, blows: false };
      events.push({ type: 'warn', way });
    }
    const { gust } = this;
    if (!gust || now < gust.at) return 0;
    if (now >= gust.at + R.gust.s) {
      this.gust = null;
      this.nextGustAt = now + R.gust.everyS * (0.75 + this.rng.next() * 0.5);
      return 0;
    }
    if (!gust.blows) events.push({ type: 'gust', way: gust.way });
    gust.blows = true;
    return gust.way * R.gust.push;
  }

  inThermal(kite: Kite): boolean {
    const { thermal } = this;
    const near = thermal && Math.abs(kite.x - thermal.x) < R.thermal.halfX;
    return Boolean(near) && this.clock.time >= (thermal?.from ?? 0);
  }

  private rise(events: KiteEvent[]): void {
    const now = this.clock.time;
    if (this.thermal && now >= this.thermal.until) {
      this.thermal = null;
      this.nextThermalAt = now + R.thermal.pauseS;
    }
    if (this.thermal || now < this.nextThermalAt) return;
    const x = (this.rng.next() * 2 - 1) * (R.halfX - 1.4);
    this.thermal = { x, from: now + 0.8, until: now + 0.8 + R.thermal.s };
    events.push({ type: 'thermal', x });
  }

  private fly(kite: Kite, wind: number, dt: number, events: KiteEvent[]): void {
    const now = this.clock.time;
    if (this.falling(kite)) {
      kite.y = Math.max(R.minY, kite.y - R.sink * dt);
      kite.tilt *= Math.exp(-2.5 * dt);
      kite.spin = 0;
      return;
    }
    const high = 1 + (R.highPull * (kite.y - R.minY)) / (R.maxY - R.minY);
    const flutter = Math.sin(now * 1.7 + kite.phase) + Math.sin(now * 2.9 + kite.phase * 3) * 0.7;
    const push = kite.tilt * R.topple + flutter * R.flutter + wind;
    kite.spin +=
      (push * high + kite.stick * R.control * Math.sqrt(high) - kite.spin * R.damping) * dt;
    kite.tilt += kite.spin * dt;
    kite.x += Math.sin(kite.tilt) * R.drift * dt;
    // Die Leine zieht sacht zurück über den Spieler.
    kite.x += (kite.home - kite.x) * 0.22 * dt;
    kite.x = Math.max(-R.halfX, Math.min(R.halfX, kite.x));
    const lift = 1 - Math.abs(kite.tilt) / R.level;
    // Je gerader, desto höher trägt ihn der Wind; ganz oben hält ihn nur, wer kaum wackelt.
    const calm = Math.min(1, lift * R.forgive) * R.windShare;
    const rising = this.inThermal(kite) ? 1 - R.windShare : 0;
    const aim = R.minY + (R.maxY - R.minY) * (calm + rising);
    kite.y += Math.max(-R.sink, Math.min(R.climb, (aim - kite.y) * R.follow)) * dt;
    kite.y = Math.max(R.minY, Math.min(R.maxY, kite.y));
    if (Math.abs(kite.tilt) < R.crash) return;
    Object.assign(kite, { fallUntil: now + R.crashS, spin: 0 });
    if (kite.y <= R.countsY) return;
    this.tally.count(kite.slot, 'sturz');
    events.push({ type: 'crash', slot: kite.slot });
  }

  private tangle(events: KiteEvent[]): void {
    const now = this.clock.time;
    const { drop, free, reach, s } = R.tangle;
    this.kites.forEach((a, index) => {
      for (const b of this.kites.slice(index + 1)) {
        if (this.falling(a) || this.falling(b) || now < Math.max(a.freeUntil, b.freeUntil))
          continue;
        if (Math.min(a.y, b.y) < R.countsY) continue;
        if (Math.hypot(a.x - b.x, a.y - b.y) > reach) continue;
        for (const kite of [a, b]) {
          Object.assign(kite, { tangledUntil: now + s, freeUntil: now + s + free });
          kite.y = Math.max(R.minY, kite.y - drop * 0.3);
          this.tally.count(kite.slot, 'knoten');
        }
        const [x, y] = [(a.x + b.x) / 2, (a.y + b.y) / 2];
        events.push({ type: 'tangle', a: a.slot, b: b.slot, x, y });
      }
    });
  }

  private score(dt: number, events: KiteEvent[]): void {
    const flying = this.kites.filter((kite) => kite.y > R.countsY && !this.falling(kite));
    flying.sort((a, b) => b.y - a.y);
    for (const [rank, kite] of flying.entries()) {
      kite.points += (R.perRank[rank] ?? 0) * dt;
      this.board.set(kite.slot, Math.floor(kite.points));
    }
    const top = flying[0]?.slot ?? null;
    if (top === this.top) return;
    this.top = top;
    if (top !== null) events.push({ type: 'lead', slot: top });
  }
}
