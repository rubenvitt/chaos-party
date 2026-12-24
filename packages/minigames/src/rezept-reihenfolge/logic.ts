/**
 * Logik von Rezept-Reihenfolge (rein, MG-098): Acht Zutaten fahren auf einem Drehteller an den
 * festen Plätzen vorbei. A wirft die vor einem in den Topf. Ob sie richtig war, zeigt sich beim
 * Hineinfallen: Nur die nächste Zutat des Rezepts zählt. Ist das Rezept fertig, kommt ein längeres.
 */
import {
  drawSequence,
  Flights,
  MatchRules,
  type Flight,
  type HighlightRule,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const REZEPT_RULES = {
  kinds: 8,
  goal: 6,
  lengths: [3, 4, 5, 6],
  /** So lange steht das Rezept an der Tafel: fest und je Zutat (s). */
  showS: 1.2,
  showEachS: 0.55,
  flightS: 0.42,
  /** Bis auf dem leeren Platz wieder dieselbe Zutat liegt. */
  refillS: 1.3,
  /** Drehung (Radiant/s), je fertigem Rezept etwas schneller. */
  spin: 0.72,
  spinUp: 0.08,
  spinMax: 1.05,
  waitS: 0.45,
  /** So lange tropft man nach einem Spritzer. */
  wetS: 1.1,
  /** Pause zwischen zwei Rezepten. */
  serveS: 1.2,
  /** Kommt so lange nichts Richtiges, geht der nächste Deckel von selbst auf. */
  hintS: 5,
} as const;
const R = REZEPT_RULES;
const TURN = Math.PI * 2;
export const PLACE = TURN / R.kinds;

export interface Cook {
  readonly slot: Slot;
  /** Winkel des Platzes am Drehteller (0 = +x, gegen den Uhrzeigersinn). */
  readonly angle: number;
  readyAt: number;
  wetUntil: number;
}

export interface Ingredient {
  readonly kind: number;
  goneUntil: number;
}

export type Throw = Flight & { readonly kind: number };

export type RezeptEvent =
  | { readonly type: 'recipe' | 'cover' | 'served' }
  | { readonly type: 'throw' | 'right' | 'wrong'; readonly cook: Cook; readonly kind: number }
  | { readonly type: 'splash'; readonly cook: Cook };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'falsch',
    min: 2,
    text: (name, n) => `${name} lässt den Topf ${n}× überkochen.`,
  },
  { kind: 'top', stat: 'nass', min: 2, text: (name, n) => `${name} bekommt ${n}× Suppe ab.` },
  { kind: 'last', stat: 'fertig', text: (name) => `${name} macht das letzte Rezept fertig.` },
];

/** Winkel im Bereich −π … π. */
export const wrap = (angle: number): number => angle - TURN * Math.round(angle / TURN);

export class RezeptLogic extends MatchRules<'falsch' | 'nass' | 'fertig'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly cooks: Cook[];
  readonly table: Ingredient[] = Array.from({ length: R.kinds }, (_, kind) => ({
    kind,
    goneUntil: 0,
  }));
  readonly flights = new Flights<{ readonly kind: number }>();
  recipe: number[] = [];
  /** So viele Zutaten sind schon richtig drin. */
  done = 0;
  cooked = 0;
  turn = 0;
  coverAt = 0;
  private lastRight = 0;
  winner: Slot | null = null;
  private nextAt = 0.4;
  private covered = true;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    // Vier Plätze stehen an den Ecken, damit niemand die Tafel verdeckt.
    const first =
      slots.length === 2 ? Math.PI : slots.length === 3 ? -Math.PI / 2 : -Math.PI * 0.75;
    this.cooks = slots.map((slot, index) => ({
      ...{ slot, angle: wrap(first + (index / slots.length) * TURN), readyAt: 0, wetUntil: 0 },
    }));
  }

  override get finished(): boolean {
    return this.winner !== null || super.finished;
  }

  cook(slot: Slot): Cook | undefined {
    return this.cooks.find((cook) => cook.slot === slot);
  }

  /** Steht das Rezept offen an der Tafel? */
  get showing(): boolean {
    return this.recipe.length > 0 && this.clock.time < this.coverAt;
  }

  /** Die Küche ist offen: Rezept abgedeckt und noch nicht fertig. */
  get cooking(): boolean {
    return this.done < this.recipe.length && !this.showing;
  }

  /** Weiß es niemand mehr, zeigt die Tafel die nächste Zutat. */
  get hinted(): boolean {
    return this.cooking && this.clock.time >= Math.max(this.lastRight, this.coverAt) + R.hintS;
  }

  /** Winkel einer Zutat auf dem Teller. */
  angleOf(kind: number): number {
    return wrap(kind * PLACE + this.turn);
  }

  /** Abstand der Zutat zum Platz (Radiant, positiv = gegen den Uhrzeigersinn davor). */
  gap(cook: Cook, kind: number): number {
    return wrap(this.angleOf(kind) - cook.angle);
  }

  /** Drehung je Sekunde; jedes Rezept läuft andersherum. */
  get spin(): number {
    const speed = Math.min(R.spinMax, R.spin + this.cooked * R.spinUp);
    return this.cooked % 2 === 0 ? speed : -speed;
  }

  /** Zutat, die gerade vor diesem Platz liegt. */
  inFront(cook: Cook): Ingredient | null {
    const near = this.table.find(({ kind }) => Math.abs(this.gap(cook, kind)) <= PLACE / 2);
    return near && this.clock.time >= near.goneUntil ? near : null;
  }

  isWet(cook: Cook): boolean {
    return this.clock.time < cook.wetUntil;
  }

  throwIn(slot: Slot): RezeptEvent | null {
    const cook = this.cook(slot);
    const now = this.clock.time;
    if (!cook || this.finished || !this.cooking || now < cook.readyAt || this.isWet(cook))
      return null;
    const front = this.inFront(cook);
    if (!front) return null;
    cook.readyAt = now + R.waitS;
    front.goneUntil = now + R.refillS;
    this.flights.launch(slot, now, R.flightS, { kind: front.kind });
    return { type: 'throw', cook, kind: front.kind };
  }

  step(dt: number): RezeptEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: RezeptEvent[] = [];
    this.turn = wrap(this.turn + this.spin * dt);
    if (this.done >= this.recipe.length && now >= this.nextAt) events.push(this.write(now));
    if (!this.covered && now >= this.coverAt) {
      this.covered = true;
      events.push({ type: 'cover' });
    }
    for (const flight of this.flights.land(now)) {
      events.push(...this.taste(flight, now));
      if (this.winner !== null) break;
    }
    return events;
  }

  private write(now: number): RezeptEvent {
    const length = R.lengths[Math.min(this.cooked, R.lengths.length - 1)] ?? 6;
    const kinds = this.table.map(({ kind }) => kind);
    this.recipe = drawSequence(kinds, length, this.rng);
    this.done = 0;
    this.covered = false;
    this.coverAt = now + R.showS + length * R.showEachS;
    return { type: 'recipe' };
  }

  private taste({ kind, slot }: Throw, now: number): RezeptEvent[] {
    const cook = this.cook(slot);
    // Nach dem letzten Schritt Nachgeworfenes landet einfach daneben.
    if (!cook || this.done >= this.recipe.length) return [];
    if (kind !== this.recipe[this.done]) return this.boilOver(cook, kind, now);
    this.done++;
    this.lastRight = now;
    if (this.board.add(slot, 1) >= R.goal) this.winner = slot;
    const events: RezeptEvent[] = [{ type: 'right', cook, kind }];
    if (this.done === this.recipe.length) {
      this.tally.count(slot, 'fertig');
      this.cooked++;
      this.nextAt = now + R.serveS;
      events.push({ type: 'served' });
    }
    return events;
  }

  /** Die Nachbarn links und rechts bekommen Suppe ab, der Werfer verliert einen Punkt. */
  private boilOver(cook: Cook, kind: number, now: number): RezeptEvent[] {
    this.tally.count(cook.slot, 'falsch');
    this.board.add(cook.slot, -1);
    cook.readyAt = now + R.wetS;
    const events: RezeptEvent[] = [{ type: 'wrong', cook, kind }];
    const index = this.cooks.indexOf(cook);
    const count = this.cooks.length;
    const sides = [this.cooks[(index + 1) % count], this.cooks[(index + count - 1) % count]];
    for (const other of new Set(sides)) {
      if (!other || other === cook) continue;
      other.wetUntil = now + R.wetS;
      this.tally.count(other.slot, 'nass');
      events.push({ type: 'splash', cook: other });
    }
    return events;
  }
}
