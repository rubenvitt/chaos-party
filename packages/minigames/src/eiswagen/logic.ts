/**
 * Logik von Eiswagen (rein, MG-153): jede Bahn ein Wagen mit drei Eiskübeln und eigener Schlange
 * davor. Manche Kundin hat Geburtstag und gibt für das ganze Eis viel Trinkgeld. Kugeln schmelzen einzeln, im Schatten kaum, in der Sonne schnell. Gezahlt wird je Kugel,
 * die beim Abgeben noch steht, dazu ein Aufschlag für die ganze Bestellung.
 */
import { MatchRules, OrderBook, OrderDesk, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const EIS_RULES = {
  flavors: 3,
  /** Ab diesem Ausschlag zeigt der Stick auf den linken oder rechten Kübel. */
  tilt: 0.4,
  scoopS: 0.42,
  /** Ein Druck so kurz vor dem Ende der Kelle gilt noch (s). */
  graceS: 0.3,
  /** So lange braucht die nächste Kundin (s). */
  walkInS: 0.7,
  /** Schmelzen je Sekunde im Schatten und in der Sonne (1 = ganze Kugel). */
  shade: 0.03,
  sun: 0.42,
  /** Dauer von Wolke und Sonne (s, von bis); vor der Sonne wird es so lange hell. */
  cloudS: [4.5, 7],
  sunS: [2.6, 4],
  warnS: 1.4,
  /** Punkte je Kugel: frisch ab `fresh`, sonst angeschmolzen. */
  fresh: 0.55,
  freshPoints: 3,
  softPoints: 1,
  whole: 3,
  /** So oft kommt ein Geburtstagskind, so viel mehr bringt dessen ganzes Eis. */
  party: 0.2,
  partyExtra: 14,
  wrong: 1,
} as const;

const R = EIS_RULES;

export interface Scoop {
  readonly kind: number;
  /** 1 = frisch, 0 = weg. */
  ice: number;
}

export interface Wagon {
  readonly slot: Slot;
  readonly desk: OrderDesk;
  /** Am Fenster steht ein Geburtstagskind. */
  party: boolean;
  pick: number;
  cone: Scoop[];
  /** Vorher geht nichts (Kelle unterwegs, neue Kundin kommt). */
  readyAt: number;
  /** Seit wann die Kundin am Fenster steht. */
  arrivedAt: number;
  scoopedAt: number;
  /** Zu früh gedrückt: wird nachgeholt, sobald die Hand frei ist. */
  queued: { readonly button: 'a' | 'b'; readonly pick: number } | null;
}

export type EisEvent =
  | { readonly type: 'sun' | 'cloud' }
  | { readonly type: 'scoop' | 'wrong' | 'drip'; readonly slot: Slot; readonly kind: number }
  | {
      readonly type: 'serve';
      readonly slot: Slot;
      readonly points: number;
      readonly whole: boolean;
    };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'ganz', min: 4, text: (name, n) => `${name} liefert ${n} perfekte Eis.` },
  { kind: 'top', stat: 'matsch', min: 3, text: (name, n) => `${name} lässt ${n} Kugeln tropfen.` },
];

export class EisLogic extends MatchRules<'ganz' | 'matsch'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly wagons: Wagon[];
  sunny = false;
  /** Wann das Wetter umschlägt. */
  turnAt: number;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    const size = (n: number) => (n < 2 ? 2 : 2 + (n % 3 === 1 ? 0 : 1) + (n % 4 === 3 ? 1 : 0));
    const plan = { kinds: R.flavors, size, strict: true, repeat: true };
    this.wagons = slots.map((slot) => ({
      ...{ slot, desk: new OrderDesk(new OrderBook(rng, plan)), party: false, pick: 1, cone: [] },
      ...{ readyAt: 0, arrivedAt: 0, scoopedAt: -9, queued: null },
    }));
    this.turnAt = this.span(R.cloudS);
  }

  wagon(slot: Slot): Wagon | undefined {
    return this.wagons.find((wagon) => wagon.slot === slot);
  }

  /** Gleich kommt die Sonne heraus. */
  get brightening(): boolean {
    return !this.sunny && this.turnAt - this.clock.time < R.warnS;
  }

  point(slot: Slot, x: number): null {
    const wagon = this.wagon(slot);
    if (wagon) wagon.pick = x < -R.tilt ? 0 : x > R.tilt ? 2 : 1;
    return null;
  }

  /** Knopf: sofort, oder gleich danach, wenn die Hand noch einen Moment zu tun hat. */
  press(slot: Slot, button: 'a' | 'b'): EisEvent | null {
    const wagon = this.wagon(slot);
    if (!wagon || this.finished) return null;
    const wait = wagon.readyAt - this.clock.time;
    if (wait > 0) {
      if (wait <= R.graceS) wagon.queued = { button, pick: wagon.pick };
      return null;
    }
    return button === 'a' ? this.scoop(wagon, wagon.pick) : this.serve(wagon);
  }

  private scoop(wagon: Wagon, pick: number): EisEvent | null {
    const { cone, desk, slot } = wagon;
    const now = this.clock.time;
    if (cone.length >= desk.wants.length) return null;
    wagon.readyAt = now + R.scoopS;
    wagon.scoopedAt = now;
    if (desk.serve(pick) === 'falsch') {
      this.board.add(slot, -R.wrong);
      return { type: 'wrong', slot, kind: pick };
    }
    cone.push({ kind: pick, ice: 1 });
    return { type: 'scoop', slot, kind: pick };
  }

  /** B: abgeben, was auf der Waffel steht. */
  private serve(wagon: Wagon): EisEvent | null {
    const { cone, desk, slot } = wagon;
    const now = this.clock.time;
    if (cone.length === 0) return null;
    const left = cone.filter(({ ice }) => ice > 0);
    const whole = left.length === desk.wants.length;
    const each = left.map(({ ice }) => (ice >= R.fresh ? R.freshPoints : R.softPoints));
    const points = each.reduce(
      (sum, value) => sum + value,
      whole ? R.whole + (wagon.party ? R.partyExtra : 0) : 0,
    );
    if (whole && left.every(({ ice }) => ice >= R.fresh)) this.tally.count(slot, 'ganz');
    this.board.add(slot, points);
    wagon.cone = [];
    desk.next(now);
    wagon.party = this.rng.next() < R.party;
    wagon.arrivedAt = now + R.walkInS;
    wagon.readyAt = wagon.arrivedAt;
    return { type: 'serve', slot, points, whole };
  }

  step(dt: number): EisEvent[] {
    if (this.finished) return [];
    const events: EisEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    if (now >= this.turnAt) {
      this.sunny = !this.sunny;
      this.turnAt = now + this.span(this.sunny ? R.sunS : R.cloudS);
      events.push({ type: this.sunny ? 'sun' : 'cloud' });
    }
    for (const wagon of this.wagons) {
      const { queued } = wagon;
      if (!queued || now < wagon.readyAt) continue;
      wagon.queued = null;
      const late = queued.button === 'a' ? this.scoop(wagon, queued.pick) : this.serve(wagon);
      if (late) events.push(late);
    }
    const melt = (this.sunny ? R.sun : R.shade) * dt;
    for (const { cone, slot } of this.wagons) {
      for (const scoop of cone) {
        if (scoop.ice <= 0) continue;
        scoop.ice = Math.max(0, scoop.ice - melt);
        if (scoop.ice > 0) continue;
        this.tally.count(slot, 'matsch');
        events.push({ type: 'drip', slot, kind: scoop.kind });
      }
    }
    return events;
  }

  private span([from, to]: readonly [number, number]): number {
    return from + this.rng.next() * (to - from);
  }
}
