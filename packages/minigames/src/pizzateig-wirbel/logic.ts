/**
 * Logik von Pizzateig-Wirbel (rein, MG-222): Teig fliegt auf einer Wurfbahn, B gibt Drehung, und
 * solange er fliegt, wächst er mit der Drehung. Die Drehung lässt nur langsam nach. In der Hand
 * steht er still: passt er in den Ring der Kundin, ist er verkauft, ist er zu klein, geht es weiter.
 */
import { MatchRules, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const TEIG_RULES = {
  start: 0.5,
  /** Wurf nach oben (m/s) und Fallen (m/s²): so bleibt der Teig knapp zwei Sekunden oben. */
  lift: 7.2,
  gravity: 8,
  /** Drehung je Druck; darüber zerreißt es den Teig; Abklingen je Sekunde. */
  spin: 1,
  maxSpin: 4.3,
  spinLoss: 0.35,
  /** Wachstum (m/s) je Drehung im Quadrat: Volle Kraft geht schnell, aber kaum genau. */
  grow: 0.034,
  /** Gewünschte Größe (von bis) und halbe Breite des Rings. */
  wants: [0.85, 1.75],
  ring: 0.13,
  exact: 0.05,
  /** Der Teig reißt so weit über dem Ring. */
  tear: 0.13,
  /** Preis einer kleinen Pizza, Aufschlag je Stufe Größe; haargenau zählt mal `perfect`. */
  fit: 3,
  step: 0.23,
  perfect: 2,
  /** Neue Kundin, neuer Teig (s); nach einem Riss dauert es länger. */
  freshS: 0.6,
  tornS: 1.3,
} as const;

const R = TEIG_RULES;

export interface Tosser {
  readonly slot: Slot;
  size: number;
  want: number;
  /** Höhe über der Hand und Steigen; `null` = liegt in der Hand. */
  y: number;
  vy: number | null;
  spin: number;
  /** Gesamtdrehung für das Bild. */
  turned: number;
  readyAt: number;
  tornAt: number;
}

export interface TeigEvent {
  readonly type: 'toss' | 'spin' | 'fit' | 'perfect' | 'small' | 'tear';
  readonly slot: Slot;
  readonly size: number;
}

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'genau', min: 2, text: (n, c) => `${n} trifft ${c}× haargenau den Ring.` },
  { kind: 'top', stat: 'loch', min: 2, text: (n, c) => `${n} macht ${c} Teige mit Fenster.` },
];

export class TeigLogic extends MatchRules<'genau' | 'loch'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly tossers: Tosser[];

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.tossers = slots.map((slot) => ({
      ...{ slot, size: R.start, want: this.wish(), y: 0, vy: null, spin: 0 },
      ...{ turned: 0, readyAt: 0, tornAt: -9 },
    }));
  }

  tosser(slot: Slot): Tosser | undefined {
    return this.tossers.find((tosser) => tosser.slot === slot);
  }

  /** A: hochwerfen oder mitten in der Luft fangen. */
  toss(slot: Slot): TeigEvent | null {
    const me = this.tosser(slot);
    if (!me || this.finished || this.clock.time < me.readyAt) return null;
    if (me.vy !== null) return this.catch(me);
    me.vy = R.lift;
    me.spin = 0;
    return { type: 'toss', slot, size: me.size };
  }

  spin(slot: Slot): TeigEvent | null {
    const me = this.tosser(slot);
    if (!me || this.finished || me.vy === null) return null;
    me.spin += R.spin;
    if (me.spin > R.maxSpin) return this.tear(me);
    return { type: 'spin', slot, size: me.size };
  }

  step(dt: number): TeigEvent[] {
    if (this.finished) return [];
    const events: TeigEvent[] = [];
    this.clock.tick(dt);
    for (const me of this.tossers) {
      if (me.vy === null) continue;
      me.vy -= R.gravity * dt;
      me.y += me.vy * dt;
      me.size += me.spin ** 2 * R.grow * dt;
      me.spin *= Math.exp(-R.spinLoss * dt);
      me.turned += me.spin * dt * 2.4;
      if (me.size > me.want + R.ring + R.tear) events.push(this.tear(me));
      else if (me.y <= 0 && me.vy < 0) events.push(this.catch(me));
    }
    return events;
  }

  private catch(me: Tosser): TeigEvent {
    const { size, slot, want } = me;
    Object.assign(me, { y: 0, vy: null, spin: 0 });
    const off = size - want;
    if (off < -R.ring) return { type: 'small', slot, size };
    if (off > R.ring) return this.tear(me);
    const exact = Math.abs(off) <= R.exact;
    if (exact) this.tally.count(slot, 'genau');
    this.board.add(slot, this.price(want) * (exact ? R.perfect : 1));
    this.fresh(me, R.freshS);
    return { type: exact ? 'perfect' : 'fit', slot, size };
  }

  /** Große Pizzen kosten mehr. */
  price(want: number): number {
    return R.fit + Math.floor((want - R.wants[0]) / R.step);
  }

  private tear(me: Tosser): TeigEvent {
    const { size, slot } = me;
    this.tally.count(slot, 'loch');
    me.tornAt = this.clock.time;
    this.fresh(me, R.tornS);
    return { type: 'tear', slot, size };
  }

  private fresh(me: Tosser, wait: number): void {
    const rest = { y: 0, vy: null, spin: 0, size: R.start, want: this.wish() };
    Object.assign(me, rest, { readyAt: this.clock.time + wait });
  }

  private wish(): number {
    const [from, to] = R.wants;
    return from + this.rng.next() * (to - from);
  }
}
