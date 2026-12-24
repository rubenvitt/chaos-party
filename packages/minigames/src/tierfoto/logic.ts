/**
 * Logik von Tierfoto (rein, MG-049): Je Person läuft immer wieder das eigene Tier durchs Bild, dazu
 * Gänse, die niemandem gehören. Der Weg eines Tiers ist eine Kette gerader Stücke, darum lässt sich
 * seine Lage auch für den gemeinten Zeitpunkt (`LagTrim`) genau bestimmen.
 */
import { LagTrim, MatchRules, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const FOTO_RULES = {
  film: 6,
  /** Halbe Breite des Rahmens und wo Tiere erscheinen. */
  frame: 1.5,
  edge: 8,
  speed: [2.8, 7],
  /** Anteil Tiere, die mitten im Bild stehen bleiben bzw. umkehren. */
  pauseShare: 0.3,
  turnShare: 0.2,
  pauseS: [0.5, 0.9],
  restS: [0.3, 1.1],
  gooseEveryS: [1.3, 2.4],
  best: 10,
  /** Näher am eigenen Tier verdirbt ein anderes das Bild. */
  bombGap: 0.95,
  bombed: 2,
  shutterS: 0.45,
} as const;

/** Gerades Stück: ab `at` bei `x` mit Tempo `v` (bis zum nächsten Stück). */
interface Leg {
  readonly at: number;
  readonly x: number;
  readonly v: number;
}

export interface Animal {
  readonly id: number;
  /** 0 = Gans, gehört niemandem. */
  readonly owner: Slot | 0;
  readonly legs: readonly Leg[];
  readonly goneAt: number;
  /** Schon fotografiert (jedes Tier gibt nur ein gutes Bild). */
  shot: boolean;
}

export interface Photographer {
  readonly slot: Slot;
  film: number;
  readyAt: number;
  nextAt: number;
  /** Letztes Bild: Punkte, verdorben, wann. */
  last: { readonly points: number; readonly bombed: boolean; readonly at: number } | null;
}

export type FotoEvent =
  | {
      readonly type: 'photo';
      readonly slot: Slot;
      readonly points: number;
      readonly bombed: boolean;
    }
  | { readonly type: 'empty'; readonly slot: Slot }
  | { readonly type: 'enter'; readonly owner: Slot | 0 };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'meister', min: 2, text: (name, n) => `${name} schießt ${n} Meisterfotos.` },
  {
    kind: 'top',
    stat: 'bombe',
    min: 2,
    text: (name, n) => `${name} hat ${n}× Fotobomber im Bild.`,
  },
  { kind: 'top', stat: 'leer', min: 2, text: (name, n) => `${name} fotografiert ${n}× nur Gras.` },
];

/** Stück des Wegs, das zur Zeit `at` gilt. */
export function legAt(animal: Animal, at: number): Leg | undefined {
  return animal.legs.findLast((leg) => leg.at <= at) ?? animal.legs[0];
}

export function positionAt(animal: Animal, at: number): number {
  const leg = legAt(animal, at);
  return leg ? leg.x + leg.v * (at - leg.at) : FOTO_RULES.edge;
}

/** Zeitpunkte, zu denen das Tier genau in der Mitte ist (stehend: Mitte der Pause). */
export function centredAt(animal: Animal): number[] {
  return animal.legs.flatMap((leg, index) => {
    const end = animal.legs[index + 1]?.at ?? animal.goneAt;
    if (leg.v === 0) return Math.abs(leg.x) < FOTO_RULES.frame ? [(leg.at + end) / 2] : [];
    const at = leg.at - leg.x / leg.v;
    return at >= leg.at && at <= end ? [at] : [];
  });
}

export class FotoLogic extends MatchRules<'meister' | 'bombe' | 'leer'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly photographers: Photographer[];
  readonly lag = new LagTrim(1);
  animals: Animal[] = [];
  private serial = 0;
  private nextGooseAt = 2.5;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.photographers = slots.map((slot, index) => {
      return { slot, film: FOTO_RULES.film, readyAt: 0, nextAt: 0.3 + index * 0.35, last: null };
    });
  }

  photographer(slot: Slot): Photographer | undefined {
    return this.photographers.find((who) => who.slot === slot);
  }

  /** Steht ein anderes Tier zur Zeit `at` direkt neben `animal`? */
  isBombed(animal: Animal, at: number): boolean {
    const x = positionAt(animal, at);
    return this.animals.some(
      (other) => other !== animal && Math.abs(positionAt(other, at) - x) < FOTO_RULES.bombGap,
    );
  }

  shoot(slot: Slot): FotoEvent | null {
    const who = this.photographer(slot);
    const R = FOTO_RULES;
    const now = this.clock.time;
    if (!who || this.finished || who.film <= 0 || now < who.readyAt) return null;
    who.film--;
    who.readyAt = now + R.shutterS;
    const at = this.lag.meant(slot, now);
    const model = this.animals.find((animal) => animal.owner === slot && !animal.shot);
    const x = model ? Math.abs(positionAt(model, at)) : Infinity;
    if (!model || x > R.frame) {
      who.last = { points: 0, bombed: false, at: now };
      this.tally.count(slot, 'leer');
      return { type: 'empty', slot };
    }
    const moving = legAt(model, at)?.v !== 0;
    const centre = centredAt(model).sort((a, b) => Math.abs(a - at) - Math.abs(b - at))[0];
    if (moving && centre !== undefined) this.lag.learn(slot, now, centre);
    const bombed = this.isBombed(model, at);
    const share = 1 - x / (R.frame * 1.1);
    const points = bombed ? R.bombed : Math.max(1, Math.round(R.best * share));
    model.shot = true;
    who.last = { points, bombed, at: now };
    this.board.add(slot, points);
    if (bombed) this.tally.count(slot, 'bombe');
    if (points >= R.best - 1) this.tally.count(slot, 'meister');
    return { type: 'photo', slot, points, bombed };
  }

  step(dt: number): FotoEvent[] {
    if (this.finished) return [];
    const events: FotoEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    this.animals = this.animals.filter((animal) => now < animal.goneAt);
    for (const who of this.photographers) {
      if (now < who.nextAt) continue;
      const animal = this.enter(who.slot, now);
      who.nextAt = animal.goneAt + this.pick(FOTO_RULES.restS);
      events.push({ type: 'enter', owner: who.slot });
    }
    if (now >= this.nextGooseAt) {
      this.nextGooseAt = now + this.pick(FOTO_RULES.gooseEveryS);
      this.enter(0, now);
      events.push({ type: 'enter', owner: 0 });
    }
    return events;
  }

  private pick([min, max]: readonly [number, number]): number {
    return min + this.rng.next() * (max - min);
  }

  private enter(owner: Slot | 0, now: number): Animal {
    const R = FOTO_RULES;
    const side = this.rng.next() < 0.5 ? -1 : 1;
    const speed = this.pick(R.speed);
    const habit = this.rng.next();
    const legs: Leg[] = [{ at: now, x: side * R.edge, v: -side * speed }];
    let leaveAt = now + (2 * R.edge) / speed;
    if (habit < R.pauseShare) {
      // Bleibt irgendwo im Rahmen stehen, selten genau in der Mitte.
      const x = (this.rng.next() * 2 - 1) * R.frame * 0.8;
      const at = now + (R.edge - side * x) / speed;
      const until = at + this.pick(R.pauseS);
      legs.push({ at, x, v: 0 }, { at: until, x, v: -side * speed });
      leaveAt = until + (R.edge + side * x) / speed;
    } else if (habit < R.pauseShare + R.turnShare) {
      // Läuft durch, merkt etwas und kommt noch einmal zurück.
      const x = -side * 3;
      const at = now + (R.edge + 3) / speed;
      legs.push({ at, x, v: side * speed * 1.15 });
      leaveAt = at + (R.edge + 3) / (speed * 1.15);
    }
    const animal: Animal = { id: this.serial++, owner, legs, goneAt: leaveAt, shot: false };
    this.animals.push(animal);
    return animal;
  }
}
