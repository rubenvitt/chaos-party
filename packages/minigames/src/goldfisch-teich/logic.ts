/**
 * Logik von Goldfisch-Teich (rein, MG-009): Rund um den Teich steht jeder auf seinem Steg. A
 * halten heißt ducken; nur zu geduckten Spielern schwimmen Fische, verweilen dort eine Weile und
 * ziehen weiter. Loslassen lässt den Kescher zuschnappen: Mehrere Fische auf einmal zählen
 * überproportional, der Goldfisch wie zwei. Mehr als vier hält das Netz nicht, dann reißt es und
 * alle entkommen. Danach steht man kurz und die übrigen Fische flüchten zu den Nachbarn.
 */
import {
  MatchRules,
  distance,
  polar,
  randomInCircle,
  type HighlightRule,
  type Point,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const TEICH_RULES = {
  radius: 5.4,
  /** Fangzone vor dem Steg: Mitte (Abstand zur Teichmitte) und Radius. */
  zoneAt: 4,
  zoneRadius: 1.15,
  /** So viel hält das Netz (Goldfische wiegen doppelt); darüber reißt es und alle entkommen. */
  netHolds: 4,
  fish: 9,
  golden: 2,
  swimSpeed: 2.3,
  goldSpeed: 3,
  fleeSpeed: 5,
  /** Verweilen am Steg (min, max), Goldfische kürzer. */
  lingerS: [1.3, 3.2],
  goldLingerS: [0.8, 1.8],
  /** So lange muss man geduckt sein, bis Fische den Steg für ruhig halten. */
  calmS: 0.4,
  /** Nach dem Zuschnappen: Netz einholen, erst dann wieder ducken. */
  snapS: 1,
  /** Gefangene Fische tauchen nach so vielen Sekunden neu auf. */
  returnS: 1.6,
  finaleS: 8,
} as const;

export interface Angler {
  readonly slot: Slot;
  /** Steg außen am Teich und Fangzone davor. */
  readonly dock: Point;
  readonly zone: Point;
  held: boolean;
  /** Geduckt seit (Spielzeit) oder `null` = steht. */
  duckedAt: number | null;
  busyUntil: number;
}

export type FishMood = 'schwimmt' | 'verweilt' | 'flieht' | 'weg';

export interface Fish {
  readonly id: number;
  readonly golden: boolean;
  x: number;
  z: number;
  heading: number;
  goal: Point;
  /** Steg, zu dem er schwimmt oder an dem er verweilt. */
  dock: Slot | null;
  mood: FishMood;
  until: number;
}

export type TeichEvent =
  | { readonly type: 'duck'; readonly who: Angler }
  | { readonly type: 'snap'; readonly who: Angler; readonly fish: number; readonly points: number }
  | { readonly type: 'torn'; readonly who: Angler }
  | { readonly type: 'finale' };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'zug',
    min: 3,
    text: (name, n) => `${name} keschert ${n} Fische auf einmal.`,
  },
  { kind: 'top', stat: 'gold', min: 2, text: (name, n) => `${name} fängt ${n} Goldfische.` },
  { kind: 'top', stat: 'riss', min: 2, text: (name, n) => `Bei ${name} reißt ${n}× das Netz.` },
  { kind: 'top', stat: 'leer', min: 3, text: (name, n) => `${name} fischt ${n}× im Trüben.` },
];

/** Punkte für einen Fang: 1, 3, 6, 10. */
export function catchPoints(count: number): number {
  return (count * (count + 1)) / 2;
}

/** Gewicht im Netz: Goldfische zählen doppelt. */
export function weight(fish: readonly Fish[]): number {
  return fish.reduce((sum, one) => sum + (one.golden ? 2 : 1), 0);
}

export class TeichLogic extends MatchRules<'zug' | 'gold' | 'leer' | 'riss'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly anglers: Angler[];
  readonly fish: Fish[];

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, TEICH_RULES.finaleS);
    this.anglers = slots.map((slot, index) => {
      const angle = Math.PI * (1.25 + (index * 2) / slots.length);
      const dock = polar(angle, TEICH_RULES.radius + 0.7);
      const zone = polar(angle, TEICH_RULES.zoneAt);
      return { slot, dock, zone, held: false, duckedAt: null, busyUntil: 0 };
    });
    this.fish = Array.from({ length: TEICH_RULES.fish }, (_, id) => {
      const at = this.openWater();
      const base = { id, golden: id < TEICH_RULES.golden, ...at, heading: 0, goal: at };
      return { ...base, dock: null, mood: 'schwimmt', until: 0 };
    });
  }

  angler(slot: Slot): Angler | undefined {
    return this.anglers.find((angler) => angler.slot === slot);
  }

  /** Fische, die der Kescher dieses Spielers gerade erwischen würde. */
  inReach(angler: Angler): Fish[] {
    return this.fish.filter(
      (fish) => fish.mood !== 'weg' && distance(fish, angler.zone) <= TEICH_RULES.zoneRadius,
    );
  }

  /** A gedrückt: ducken (während das Netz eingeholt wird, sobald es geht). */
  duck(slot: Slot): void {
    const who = this.angler(slot);
    if (who) who.held = true;
  }

  /** A losgelassen: zuschnappen. */
  release(slot: Slot): TeichEvent | null {
    const who = this.angler(slot);
    if (!who) return null;
    who.held = false;
    if (who.duckedAt === null || this.finished) return null;
    const now = this.clock.time;
    who.duckedAt = null;
    who.busyUntil = now + TEICH_RULES.snapS;
    const caught = this.inReach(who);
    const worth = weight(caught);
    if (worth > TEICH_RULES.netHolds) {
      this.tally.count(slot, 'riss');
      for (const fish of caught) this.flee(fish, slot);
      return { type: 'torn', who };
    }
    for (const fish of caught) {
      if (fish.golden) this.tally.count(slot, 'gold');
      Object.assign(fish, { mood: 'weg', dock: null, until: now + TEICH_RULES.returnS });
    }
    const points = catchPoints(worth);
    this.board.add(slot, points);
    if (caught.length > 0) this.tally.peak(slot, 'zug', caught.length);
    else this.tally.count(slot, 'leer');
    for (const fish of this.fish) if (fish.dock === slot) this.flee(fish, slot);
    return { type: 'snap', who, fish: caught.length, points };
  }

  step(dt: number): TeichEvent[] {
    if (this.finished) return [];
    const events: TeichEvent[] = [];
    if (this.clock.tick(dt).finaleStarted) events.push({ type: 'finale' });
    const now = this.clock.time;
    for (const who of this.anglers) {
      if (!who.held || who.duckedAt !== null || now < who.busyUntil) continue;
      who.duckedAt = now;
      events.push({ type: 'duck', who });
    }
    for (const fish of this.fish) this.swim(fish, now, dt);
    return events;
  }

  private swim(fish: Fish, now: number, dt: number): void {
    if (fish.mood === 'weg') {
      if (now < fish.until) return;
      const at = randomInCircle(() => this.rng.next(), 1);
      Object.assign(fish, at, { goal: at, mood: 'schwimmt', dock: null });
    }
    if (fish.mood === 'verweilt') {
      if (now < fish.until) return;
      this.leave(fish);
    }
    const { swimSpeed, goldSpeed, fleeSpeed } = TEICH_RULES;
    const calm = fish.golden ? goldSpeed : swimSpeed;
    const step = (fish.mood === 'flieht' ? fleeSpeed : calm) * dt;
    const gap = distance(fish, fish.goal);
    if (gap > step) {
      fish.heading = Math.atan2(fish.goal.x - fish.x, fish.goal.z - fish.z);
      fish.x += Math.sin(fish.heading) * step;
      fish.z += Math.cos(fish.heading) * step;
      return;
    }
    if (fish.dock !== null) {
      const [min, max] = fish.golden ? TEICH_RULES.goldLingerS : TEICH_RULES.lingerS;
      fish.mood = 'verweilt';
      fish.until = now + min + this.rng.next() * (max - min);
      return;
    }
    fish.mood = 'schwimmt';
    this.seek(fish, now);
  }

  /** Nächstes Ziel: ein ruhiger Steg (nahe bevorzugt) oder freies Wasser. */
  private seek(fish: Fish, now: number, not: Slot | null = null): void {
    const calm = this.anglers.filter(
      (who) => who.slot !== not && who.duckedAt !== null && now - who.duckedAt >= TEICH_RULES.calmS,
    );
    if (calm.length === 0 || this.rng.next() < 0.25) {
      fish.goal = this.openWater();
      fish.dock = null;
      return;
    }
    const dock = this.rng.pick(calm);
    const spot = randomInCircle(() => this.rng.next(), TEICH_RULES.zoneRadius * 0.7);
    fish.goal = { x: dock.zone.x + spot.x, z: dock.zone.z + spot.z };
    fish.dock = dock.slot;
  }

  private leave(fish: Fish): void {
    fish.mood = 'schwimmt';
    fish.dock = null;
    fish.goal = this.openWater();
  }

  private flee(fish: Fish, from: Slot): void {
    fish.mood = 'flieht';
    this.seek(fish, this.clock.time, from);
  }

  private openWater(): Point {
    return randomInCircle(() => this.rng.next(), 2.4);
  }
}
