/**
 * Logik von Angel-Auswurf (rein, MG-067): Fische ziehen quer durch alle Bahnen. A halten bestimmt
 * die Wurfweite, loslassen wirft aus. Beißt einer, kurbelt A ihn heran, wirksam aber nur mit dem
 * Stick gegen seine Fluchtrichtung. Große ziehen stärker und reißen einen sonst ins Wasser.
 */
import { MatchRules, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const ANGEL_RULES = {
  goalKg: 20,
  halfX: 8,
  nearZ: 1.6,
  farZ: 9.4,
  /** Von leer bis voll geladen; danach fällt die Kraft wieder. */
  chargeS: 1.6,
  castS: 0.5,
  biteR: 1,
  shadows: 9,
  /** Fischarten: Kilo, Zug je Sekunde, Tempo, Häufigkeit. */
  kinds: [
    { kg: 1, pull: 0.08, speed: 1.5, weight: 5 },
    { kg: 3, pull: 0.15, speed: 1.2, weight: 3 },
    { kg: 6, pull: 0.24, speed: 0.85, weight: 1.7 },
  ],
  startProgress: 0.35,
  /** Ein Zug bei vollem Abstand zum vorigen; hastiges Tippen bringt anteilig weniger. */
  tapGain: 0.11,
  fullTapS: 0.17,
  /** Ohne Gegenhalten hilft ein Zug nur so viel. */
  slack: 0.6,
  counter: 0.35,
  turnS: [1.1, 2.2],
  reelS: 0.35,
  wetS: 1.7,
} as const;

export interface Fish {
  readonly id: number;
  kind: number;
  x: number;
  z: number;
  dir: 1 | -1;
}

export type AnglerPhase = 'bereit' | 'laden' | 'wurf' | 'warten' | 'drill' | 'nass' | 'holen';

export interface Angler {
  readonly slot: Slot;
  readonly x: number;
  phase: AnglerPhase;
  /** Ende der Phase (Wurf, Einholen, nass). */
  until: number;
  power: number;
  chargeAt: number;
  /** Schwimmer: Ziel des Wurfs. */
  bobZ: number;
  castFrom: number;
  stickX: number;
  /** Kampf: Art des Fischs, Fortschritt, Fluchtrichtung. */
  kind: number;
  progress: number;
  dir: 1 | -1;
  turnAt: number;
  tapAt: number;
}

export interface AngelEvent {
  readonly type: 'cast' | 'plop' | 'bite' | 'tap' | 'turn' | 'catch' | 'escape' | 'splash';
  readonly who: Angler;
}

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'bad', text: (name, n) => `${name} geht ${n}× baden.` },
  { kind: 'top', stat: 'gross', min: 2, text: (name, n) => `${name} zieht ${n} Riesen an Land.` },
  { kind: 'top', stat: 'klein', min: 4, text: (name, n) => `${name} sammelt ${n} Sardinen.` },
];

/** Wurftiefe zu einer Ladung 0 … 1. */
export function castDepth(power: number): number {
  return ANGEL_RULES.nearZ + power * (ANGEL_RULES.farZ - ANGEL_RULES.nearZ);
}

export class AngelLogic extends MatchRules<'bad' | 'gross' | 'klein'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly anglers: Angler[];
  readonly fish: Fish[];

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.anglers = slots.map((slot, index) => {
      const x = ((index + 0.5) / slots.length - 0.5) * 12;
      const cast = { phase: 'bereit' as const, until: 0, power: 0, chargeAt: 0, castFrom: 0 };
      const fight = { kind: 0, progress: 0, dir: 1 as const, turnAt: 0, tapAt: 0 };
      return { slot, x, ...cast, bobZ: 0, stickX: 0, ...fight };
    });
    this.fish = Array.from({ length: ANGEL_RULES.shadows }, (_, id) => {
      const fish: Fish = { id, kind: 0, x: 0, z: 0, dir: 1 };
      this.enter(fish);
      fish.x = (rng.next() * 2 - 1) * ANGEL_RULES.halfX;
      return fish;
    });
  }

  override get finished(): boolean {
    return super.finished || this.slots.some((slot) => this.board.get(slot) >= ANGEL_RULES.goalKg);
  }

  angler(slot: Slot): Angler | undefined {
    return this.anglers.find((who) => who.slot === slot);
  }

  setStick(slot: Slot, x: number): null {
    const who = this.angler(slot);
    if (who) who.stickX = x;
    return null;
  }

  /** Hält der Stick gegen die Fluchtrichtung? */
  counters(who: Angler): boolean {
    return who.stickX * who.dir <= -ANGEL_RULES.counter;
  }

  press(slot: Slot): AngelEvent | null {
    const R = ANGEL_RULES;
    const who = this.angler(slot);
    const now = this.clock.time;
    if (!who || this.finished) return null;
    if (who.phase === 'bereit') {
      who.phase = 'laden';
      who.chargeAt = now;
      who.power = 0;
    } else if (who.phase === 'warten') {
      who.phase = 'holen';
      who.until = now + R.reelS;
    } else if (who.phase === 'drill') {
      const full = Math.min(1, (now - who.tapAt) / R.fullTapS);
      who.tapAt = now;
      who.progress += R.tapGain * full * (this.counters(who) ? 1 : R.slack);
      return { type: 'tap', who };
    }
    return null;
  }

  release(slot: Slot): AngelEvent | null {
    const who = this.angler(slot);
    if (who?.phase !== 'laden' || this.finished) return null;
    who.phase = 'wurf';
    who.castFrom = this.clock.time;
    who.until = this.clock.time + ANGEL_RULES.castS;
    who.bobZ = castDepth(who.power);
    return { type: 'cast', who };
  }

  step(dt: number): AngelEvent[] {
    if (this.finished) return [];
    const events: AngelEvent[] = [];
    this.clock.tick(dt);
    for (const fish of this.fish) {
      fish.x += fish.dir * (ANGEL_RULES.kinds[fish.kind]?.speed ?? 1) * dt;
      if (Math.abs(fish.x) > ANGEL_RULES.halfX + 1) this.enter(fish);
    }
    for (const who of this.anglers) this.stepAngler(who, dt, events);
    return events;
  }

  private stepAngler(who: Angler, dt: number, events: AngelEvent[]): void {
    const R = ANGEL_RULES;
    const now = this.clock.time;
    switch (who.phase) {
      case 'laden': {
        const share = ((now - who.chargeAt) / R.chargeS) % 2;
        who.power = share <= 1 ? share : 2 - share;
        return;
      }
      case 'wurf':
        if (now < who.until) return;
        who.phase = 'warten';
        events.push({ type: 'plop', who });
        return;
      case 'warten': {
        const bite = this.fish.find(
          ({ x, z }) => Math.hypot(x - who.x, (z - who.bobZ) * 0.9) < R.biteR,
        );
        if (!bite) return;
        who.phase = 'drill';
        who.kind = bite.kind;
        who.progress = R.startProgress;
        who.dir = bite.dir;
        who.tapAt = now;
        who.turnAt = now + this.between(R.turnS);
        this.enter(bite);
        events.push({ type: 'bite', who });
        return;
      }
      case 'drill':
        this.fight(who, dt, now, events);
        return;
      case 'holen':
      case 'nass':
        if (now >= who.until) who.phase = 'bereit';
        return;
      case 'bereit':
    }
  }

  private fight(who: Angler, dt: number, now: number, events: AngelEvent[]): void {
    const R = ANGEL_RULES;
    const { kg = 1, pull = 0 } = R.kinds[who.kind] ?? {};
    if (now >= who.turnAt) {
      who.dir = who.dir === 1 ? -1 : 1;
      who.turnAt = now + this.between(R.turnS);
      events.push({ type: 'turn', who });
    }
    who.progress -= pull * dt;
    if (who.progress >= 1) {
      this.board.add(who.slot, kg);
      if (kg >= 6) this.tally.count(who.slot, 'gross');
      if (kg === 1) this.tally.count(who.slot, 'klein');
      who.phase = 'bereit';
      events.push({ type: 'catch', who });
    } else if (who.progress <= 0) {
      const wet = kg > 1;
      who.phase = wet ? 'nass' : 'bereit';
      who.until = now + R.wetS;
      if (wet) this.tally.count(who.slot, 'bad');
      events.push({ type: wet ? 'splash' : 'escape', who });
    }
  }

  /** Neuer Fisch schwimmt von einer Seite herein. */
  private enter(fish: Fish): void {
    const { farZ, halfX, kinds, nearZ } = ANGEL_RULES;
    let left = this.rng.next() * kinds.reduce((sum, { weight }) => sum + weight, 0);
    fish.kind = kinds.findIndex(({ weight }) => (left -= weight) < 0);
    fish.dir = this.rng.next() < 0.5 ? 1 : -1;
    fish.x = -fish.dir * (halfX + 1);
    // Große stehen weiter draußen.
    const reach = this.rng.next() * 0.7 + fish.kind * 0.15;
    fish.z = nearZ + 0.4 + reach * (farZ - nearZ - 0.6);
  }

  private between([low, high]: readonly [number, number]): number {
    return low + this.rng.next() * (high - low);
  }
}
