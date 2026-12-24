/**
 * Logik von Knopfkante (rein, MG-213): Jeder schnipst je Runde vier Knöpfe von der vorderen Kante.
 * Der Fingerhut wandert, A hält ihn fest und lädt auf und wieder ab, Loslassen schnipst. Knöpfe
 * gleiten mit Reibung, stoßen sich und fallen über den Rand. Am Rundenende zählt, was liegt.
 */
import { MatchRules, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const KNOPF_RULES = {
  rounds: 3,
  /** Eine Runde samt Zählpause am Ende, immer gleich lang. */
  roundS: 16,
  countS: 2.6,
  /** Spätestens dann wird nicht mehr geschnipst, damit alles ausrollt. */
  lastFlickS: 11.6,
  buttons: 4,
  halfX: 4.6,
  /** Vordere und hintere Tischkante. */
  front: 4,
  back: -4.4,
  startZ: 3.5,
  radius: 0.42,
  friction: 6,
  bounce: 0.6,
  /** Pendeln des Fingerhuts (s hin und zurück) und Aufladen (s bis voll). */
  sweepS: 4.4,
  chargeS: 1.15,
  power: [3.5, 10.6],
  reloadS: 0.65,
  /** Streifen von hinten: ab dieser Tiefe so viele Punkte. */
  zones: [
    { to: -3.2, points: 5 },
    { to: -1.9, points: 3 },
    { to: -0.4, points: 2 },
    { to: 1.6, points: 1 },
  ],
  weights: [1, 1, 2],
} as const;
const R = KNOPF_RULES;

export interface Button {
  readonly id: number;
  readonly slot: Slot;
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** Seit wann er fällt, sonst `null`. */
  fellAt: number | null;
  /** Wer ihn zuletzt angeschubst hat. */
  pushedBy: Slot;
}

export interface Flicker {
  readonly slot: Slot;
  /** Anteil am Pendelweg, damit nicht alle an derselben Stelle stehen. */
  readonly offset: number;
  x: number;
  left: number;
  /** Seit wann er ausholt, sonst `null`. */
  chargeAt: number | null;
  readyAt: number;
}

export type KnopfEvent =
  | { readonly type: 'charge'; readonly flicker: Flicker }
  | { readonly type: 'flick'; readonly button: Button }
  | { readonly type: 'clack'; readonly button: Button; readonly speed: number }
  | { readonly type: 'fall'; readonly button: Button }
  | { readonly type: 'count' | 'round' };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'kante',
    min: 3,
    text: (name, n) => `${name} legt ${n} Knöpfe an die Kante.`,
  },
  {
    kind: 'top',
    stat: 'schubs',
    min: 2,
    text: (name, n) => `${name} schubst ${n} fremde Knöpfe vom Tisch.`,
  },
  {
    kind: 'top',
    stat: 'weg',
    min: 4,
    text: (name, n) => `${name} sucht ${n} Knöpfe unterm Tisch.`,
  },
];

export class KnopfLogic extends MatchRules<'kante' | 'schubs' | 'weg'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly flickers: Flicker[];
  readonly buttons: Button[] = [];
  round = 0;
  counted = false;
  private serial = 1;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, R.roundS);
    this.flickers = slots.map((slot, index) => {
      const offset = index / slots.length;
      return { slot, offset, x: 0, left: R.buttons, chargeAt: null, readyAt: 0 };
    });
    for (const flicker of this.flickers) flicker.x = this.sweepX(flicker, 0);
  }

  flicker(slot: Slot): Flicker | undefined {
    return this.flickers.find((flicker) => flicker.slot === slot);
  }

  get roundTime(): number {
    return this.clock.time - this.round * R.roundS;
  }

  /** Wo der Fingerhut zur Zeit `at` steht, wenn niemand drückt. */
  sweepX(flicker: Flicker, at: number): number {
    return Math.sin((at / R.sweepS + flicker.offset) * Math.PI * 2) * (R.halfX - 0.6);
  }

  /** Kraft 0–1: lädt auf und wieder ab. */
  charge(flicker: Flicker, at = this.clock.time): number {
    if (flicker.chargeAt === null) return 0;
    const turn = ((at - flicker.chargeAt) / R.chargeS) % 2;
    return turn <= 1 ? turn : 2 - turn;
  }

  /** Punkte, die ein Knopf an dieser Stelle bringt (ohne Rundengewicht). */
  worth({ z, fellAt }: Pick<Button, 'z' | 'fellAt'>): number {
    if (fellAt !== null) return 0;
    return R.zones.find(({ to }) => z <= to)?.points ?? 0;
  }

  /** Was die Knöpfe eines Spielers gerade wert sind. */
  table(slot: Slot): number {
    const own = this.buttons.filter((button) => button.slot === slot);
    return own.reduce((sum, button) => sum + this.worth(button), 0) * (R.weights[this.round] ?? 1);
  }

  /** Stand samt allem, was noch auf dem Tisch liegt. */
  live(slot: Slot): number {
    return this.board.get(slot) + (this.counted ? 0 : this.table(slot));
  }

  press(slot: Slot): KnopfEvent | null {
    const flicker = this.flicker(slot);
    const now = this.clock.time;
    if (!flicker || this.finished || flicker.chargeAt !== null || !this.mayFlick(flicker))
      return null;
    flicker.chargeAt = now;
    return { type: 'charge', flicker };
  }

  release(slot: Slot): KnopfEvent | null {
    const flicker = this.flicker(slot);
    if (!flicker || flicker.chargeAt === null || this.finished) return null;
    const [min, max] = R.power;
    const speed = min + (max - min) * this.charge(flicker);
    flicker.chargeAt = null;
    flicker.left--;
    flicker.readyAt = this.clock.time + R.reloadS;
    const place = { x: flicker.x, z: R.startZ, vx: 0, vz: -speed };
    const button = { id: this.serial++, slot, ...place, fellAt: null, pushedBy: slot };
    this.buttons.push(button);
    return { type: 'flick', button };
  }

  mayFlick(flicker: Flicker): boolean {
    const now = this.clock.time;
    return flicker.left > 0 && now >= flicker.readyAt && this.roundTime < R.lastFlickS;
  }

  step(dt: number): KnopfEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: KnopfEvent[] = [];
    if (this.roundTime >= R.roundS && this.round + 1 < R.rounds) {
      this.round++;
      this.counted = false;
      this.buttons.length = 0;
      for (const flicker of this.flickers) flicker.left = R.buttons;
      events.push({ type: 'round' });
    }
    for (const flicker of this.flickers) {
      if (flicker.chargeAt === null) flicker.x = this.sweepX(flicker, now);
      else if (this.roundTime >= R.lastFlickS) {
        // Zu lange gezögert: Der Knopf geht von selbst los.
        const event = this.release(flicker.slot);
        if (event) events.push(event);
      }
    }
    this.slide(now, dt, events);
    if (!this.counted && this.roundTime >= R.roundS - R.countS) {
      this.count();
      events.push({ type: 'count' });
    }
    return events;
  }

  private count(): void {
    this.counted = true;
    for (const { slot } of this.flickers) this.board.add(slot, this.table(slot));
    for (const button of this.buttons) {
      Object.assign(button, { vx: 0, vz: 0 });
      if (this.worth(button) === 5) this.tally.count(button.slot, 'kante');
    }
  }

  private slide(now: number, dt: number, events: KnopfEvent[]): void {
    const live = this.buttons.filter(({ fellAt }) => fellAt === null);
    for (const button of live) {
      const speed = Math.hypot(button.vx, button.vz);
      const slow = speed > 0 ? Math.max(0, speed - R.friction * dt) / speed : 0;
      button.vx *= slow;
      button.vz *= slow;
      button.x += button.vx * dt;
      button.z += button.vz * dt;
    }
    for (const [index, a] of live.entries()) {
      for (const b of live.slice(index + 1)) this.collide(a, b, events);
    }
    for (const button of live) {
      if (button.z > R.back && button.z < R.front && Math.abs(button.x) < R.halfX) continue;
      button.fellAt = now;
      this.tally.count(button.slot, 'weg');
      if (button.pushedBy !== button.slot) this.tally.count(button.pushedBy, 'schubs');
      events.push({ type: 'fall', button });
    }
  }

  private collide(a: Button, b: Button, events: KnopfEvent[]): void {
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const gap = Math.hypot(dx, dz);
    if (gap >= R.radius * 2) return;
    // Genau übereinander: nach hinten trennen.
    const [nx, nz] = gap < 1e-6 ? [0, -1] : [dx / gap, dz / gap];
    const push = (R.radius * 2 - gap) / 2;
    a.x -= nx * push;
    a.z -= nz * push;
    b.x += nx * push;
    b.z += nz * push;
    const closing = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
    if (closing <= 0) return;
    const impulse = (closing * (1 + R.bounce)) / 2;
    const [fast, slow] = Math.hypot(a.vx, a.vz) > Math.hypot(b.vx, b.vz) ? [a, b] : [b, a];
    a.vx -= impulse * nx;
    a.vz -= impulse * nz;
    b.vx += impulse * nx;
    b.vz += impulse * nz;
    slow.pushedBy = fast.pushedBy;
    if (closing > 0.6) events.push({ type: 'clack', button: slow, speed: closing });
  }
}
