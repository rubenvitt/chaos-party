/**
 * Logik von Heiße Kartoffel (rein, MG-050): Kartoffeln wandern reihum. Sie glimmen im Wechsel auf
 * und ab, werden stufenweise heißer und platzen nach einer versteckten Zeit. Weitergeben im Glühen
 * zählt die Stufe, im Dunkeln verbrennt man sich die Finger.
 */
import { Deck, MatchRules, SIGNAL_GRACE_S, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const KARTOFFEL_RULES = {
  potatoes: 2,
  /** Alle so viele Sekunden eine Stufe heißer. */
  levelS: 1.9,
  maxLevel: 5,
  /** Punkte fürs Weitergeben je Stufe. */
  worth: [1, 2, 4, 6, 8],
  /** Versteckte Zeit bis zum Platzen (s). */
  fuseS: [5, 11],
  /** Dunkel und glühend, bei kalter und bei heißester Kartoffel (s). */
  darkS: [0.85, 0.45],
  glowS: [0.8, 0.5],
  flightS: 0.55,
  burnS: 0.8,
  penalty: 6,
  sootS: 1.5,
  respawnS: 1,
} as const;

export interface Potato {
  readonly id: number;
  holder: Slot;
  /** Flug: von wem und bis wann (`null` = liegt in der Hand). */
  flight: { readonly from: Slot; readonly until: number } | null;
  /** Alter ohne Flugzeit; bestimmt Stufe und Platzen. */
  age: number;
  readonly fuse: number;
  glowing: boolean;
  /** Letzter und nächster Wechsel zwischen dunkel und glühend. */
  changedAt: number;
  changeAt: number;
}

export interface Cook {
  readonly slot: Slot;
  burnUntil: number;
  sootUntil: number;
}

export interface KartoffelEvent {
  readonly type: 'serve' | 'pass' | 'ouch' | 'burst' | 'glow';
  readonly slot: Slot;
  readonly level?: number;
  readonly points?: number;
}

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'mut', min: 2, text: (name, n) => `${name} gibt ${n}× glutrot weiter.` },
  { kind: 'top', stat: 'geplatzt', min: 2, text: (name, n) => `${name} ist ${n}× voller Ruß.` },
  { kind: 'top', stat: 'finger', min: 3, text: (name, n) => `${name} verbrennt sich ${n}×.` },
];

export class KartoffelLogic extends MatchRules<'mut' | 'geplatzt' | 'finger'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly cooks: Cook[];
  potatoes: Potato[] = [];
  private readonly servings: Deck<Slot>;
  private readonly serveAt: number[];
  private serial = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.servings = new Deck(slots, rng);
    this.cooks = slots.map((slot) => ({ slot, burnUntil: 0, sootUntil: 0 }));
    this.serveAt = Array.from({ length: KARTOFFEL_RULES.potatoes }, (_, n) => 0.5 + n * 1.2);
  }

  cook(slot: Slot): Cook | undefined {
    return this.cooks.find((cook) => cook.slot === slot);
  }

  /** Hitzestufe 1 bis `maxLevel`. */
  level(potato: Potato): number {
    const { levelS, maxLevel } = KARTOFFEL_RULES;
    return Math.min(maxLevel, 1 + Math.floor(potato.age / levelS));
  }

  /** Kartoffeln in der Hand von `slot`, heißeste zuerst. */
  held(slot: Slot): Potato[] {
    return this.potatoes
      .filter((potato) => potato.holder === slot && !potato.flight)
      .sort((a, b) => b.age - a.age);
  }

  canPass(potato: Potato): boolean {
    return potato.glowing || this.clock.time - potato.changedAt < SIGNAL_GRACE_S;
  }

  pass(slot: Slot): KartoffelEvent | null {
    const cook = this.cook(slot);
    const R = KARTOFFEL_RULES;
    const now = this.clock.time;
    if (!cook || this.finished || now < Math.max(cook.burnUntil, cook.sootUntil)) return null;
    const held = this.held(slot);
    if (held.length === 0) return null;
    const potato = held.find((entry) => this.canPass(entry));
    if (!potato) {
      cook.burnUntil = now + R.burnS;
      this.tally.count(slot, 'finger');
      return { type: 'ouch', slot };
    }
    const level = this.level(potato);
    const points = R.worth[level - 1] ?? 1;
    this.board.add(slot, points);
    if (level >= R.maxLevel - 1) this.tally.count(slot, 'mut');
    potato.holder = this.slots[(this.slots.indexOf(slot) + 1) % this.slots.length] ?? slot;
    potato.flight = { from: slot, until: now + R.flightS };
    this.dim(potato, now + R.flightS);
    return { type: 'pass', slot, level, points };
  }

  step(dt: number): KartoffelEvent[] {
    if (this.finished) return [];
    const events: KartoffelEvent[] = [];
    const R = KARTOFFEL_RULES;
    this.clock.tick(dt);
    const now = this.clock.time;
    for (const potato of [...this.potatoes]) {
      if (potato.flight) {
        if (now >= potato.flight.until) potato.flight = null;
        continue;
      }
      potato.age += dt;
      if (potato.age >= potato.fuse) {
        events.push(this.burst(potato, now));
        continue;
      }
      if (now < potato.changeAt) continue;
      potato.glowing = !potato.glowing;
      potato.changedAt = now;
      potato.changeAt = now + this.phaseS(potato, potato.glowing ? R.glowS : R.darkS);
      if (potato.glowing) events.push({ type: 'glow', slot: potato.holder });
    }
    while ((this.serveAt[0] ?? Infinity) <= now) {
      this.serveAt.shift();
      events.push(this.serve(now));
    }
    return events;
  }

  private phaseS(potato: Potato, [cold, hot]: readonly [number, number]): number {
    const heat = (this.level(potato) - 1) / (KARTOFFEL_RULES.maxLevel - 1);
    return cold + (hot - cold) * heat;
  }

  private dim(potato: Potato, from: number): void {
    potato.glowing = false;
    // Weit zurück, damit die Nachfrist des alten Glühens nicht beim Nächsten gilt.
    potato.changedAt = -9;
    potato.changeAt = from + this.phaseS(potato, KARTOFFEL_RULES.darkS);
  }

  private burst(potato: Potato, now: number): KartoffelEvent {
    const R = KARTOFFEL_RULES;
    const slot = potato.holder;
    this.potatoes = this.potatoes.filter((entry) => entry !== potato);
    this.serveAt.push(now + R.respawnS);
    const cook = this.cook(slot);
    if (cook) cook.sootUntil = now + R.sootS;
    this.board.add(slot, -Math.min(R.penalty, this.board.get(slot)));
    this.tally.count(slot, 'geplatzt');
    return { type: 'burst', slot };
  }

  private serve(now: number): KartoffelEvent {
    const { fuseS } = KARTOFFEL_RULES;
    const slot = this.servings.draw();
    const potato: Potato = {
      id: this.serial++,
      holder: slot,
      flight: null,
      age: 0,
      fuse: fuseS[0] + this.rng.next() * (fuseS[1] - fuseS[0]),
      glowing: false,
      changedAt: -9,
      changeAt: 0,
    };
    this.dim(potato, now);
    this.potatoes.push(potato);
    return { type: 'serve', slot };
  }
}
