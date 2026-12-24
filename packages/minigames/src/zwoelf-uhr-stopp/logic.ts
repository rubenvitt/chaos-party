/**
 * Logik von Zwölf-Uhr-Stopp (rein, MG-037): Je Runde dreht jeder Zeiger dreimal an der Zwölf
 * vorbei, jede Umdrehung kürzer und mehr wert. Die Zeiger starten versetzt, haben aber gleich
 * viel Zeit. Ein Stopp zählt nach dem Winkel zur nächsten Zwölf und gilt endgültig.
 */
import { LAG_RULES, LagTrim, MatchRules, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const UHR_RULES = {
  /** Dauer der Umdrehung vor der 1., 2. und 3. Zwölf (s), je Runde mal `quicker`. */
  lapS: [2, 1.25, 0.8],
  quicker: 0.94,
  worth: [4, 7, 10],
  /** Ab diesem Winkel zur Zwölf (Grad) gibt es nichts mehr. */
  zeroDeg: 50,
  /** So genau schlägt der Gong. */
  gongDeg: 6,
  gongBonus: 2,
  /** Versatz der Zeiger beim Start (Anteil einer Umdrehung). */
  spread: 0.16,
  readyS: 0.9,
  showS: 1.5,
} as const;

export interface Hand {
  readonly slot: Slot;
  /** Zeitpunkte, zu denen dieser Zeiger auf der Zwölf steht. */
  passes: readonly number[];
  /** Winkel nach dem Stopp (Grad, 0 = Zwölf), `null` = dreht noch. */
  stopped: number | null;
  /** Nummer der Umdrehung beim Stopp (0–2). */
  lap: number;
  gained: number;
}

export type UhrEvent =
  | { readonly type: 'round' }
  | { readonly type: 'twelve'; readonly slot: Slot; readonly lap: number }
  | { readonly type: 'stop'; readonly slot: Slot; readonly points: number; readonly gong: boolean }
  | { readonly type: 'asleep'; readonly slot: Slot };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'gong', text: (name, n) => `${name} schlägt ${n}× den Gong.` },
  { kind: 'top', stat: 'bold', min: 2, text: (name, n) => `${name} zockt ${n}× bis zuletzt.` },
  { kind: 'top', stat: 'asleep', text: (name) => `${name} verschläft die Zwölf.` },
];

export class UhrLogic extends MatchRules<'gong' | 'bold' | 'asleep'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly hands: Hand[];
  /** Nur ein Druck je Runde: Der Ausgleich muss schnell lernen. */
  readonly lag = new LagTrim(1);
  round = -1;
  laps: readonly number[] = UHR_RULES.lapS;
  startAt = 0;
  private endAt = 0;
  private over = false;
  /** Hat in dieser Runde jemand gestoppt? */
  private awake = false;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.hands = slots.map((slot) => ({ slot, passes: [], stopped: null, lap: 0, gained: 0 }));
    this.wind(0);
  }

  override get finished(): boolean {
    return this.over || super.finished;
  }

  hand(slot: Slot): Hand | undefined {
    return this.hands.find((hand) => hand.slot === slot);
  }

  /** Winkel eines Zeigers zur Zeit `at` (Grad im Uhrzeigersinn; 0, 360, 720 = Zwölf). */
  angleAt(hand: Hand, at: number): number {
    const time = Math.max(this.startAt, at);
    const lap = Math.max(
      0,
      hand.passes.findIndex((pass) => time < pass),
    );
    const past = time >= (hand.passes[2] ?? Infinity);
    const index = past ? 2 : lap;
    return 360 * (index + (time - (hand.passes[index] ?? 0)) / (this.laps[index] ?? 1));
  }

  /** Wo der Zeiger gerade zu sehen ist (Grad). */
  shown(hand: Hand): number {
    return hand.stopped ?? this.angleAt(hand, this.clock.time);
  }

  stop(slot: Slot): UhrEvent | null {
    const hand = this.hand(slot);
    const now = this.clock.time;
    if (hand?.stopped !== null || this.finished || now < this.startAt) return null;
    const angle = this.angleAt(hand, this.lag.meant(slot, now));
    const lap = Math.max(0, Math.min(2, Math.round(angle / 360)));
    const miss = Math.abs(angle - lap * 360);
    this.lag.learn(slot, now, hand.passes[lap] ?? now);
    const R = UHR_RULES;
    const gong = miss <= R.gongDeg;
    const share = Math.max(0, 1 - miss / R.zeroDeg);
    this.awake = true;
    hand.stopped = angle;
    hand.lap = lap;
    hand.gained = Math.round((R.worth[lap] ?? 0) * share) + (gong ? R.gongBonus : 0);
    this.board.add(slot, hand.gained);
    if (gong) this.tally.count(slot, 'gong');
    if (lap === 2) this.tally.count(slot, 'bold');
    return { type: 'stop', slot, points: hand.gained, gong };
  }

  step(dt: number): UhrEvent[] {
    if (this.finished) return [];
    const events: UhrEvent[] = [];
    const before = this.clock.time;
    this.clock.tick(dt);
    const now = this.clock.time;
    for (const hand of this.hands) {
      if (hand.stopped !== null) continue;
      const lap = hand.passes.findIndex((pass) => before < pass && now >= pass);
      if (lap >= 0) events.push({ type: 'twelve', slot: hand.slot, lap });
      const last = hand.passes[2] ?? 0;
      if (now < last + (this.laps[2] ?? 0) * 0.25 + LAG_RULES.maxS) continue;
      hand.stopped = this.angleAt(hand, now);
      hand.lap = 2;
      this.tally.count(hand.slot, 'asleep');
      events.push({ type: 'asleep', slot: hand.slot });
    }
    const allDone = this.hands.every((hand) => hand.stopped !== null);
    if (allDone && this.endAt === 0) this.endAt = now + UHR_RULES.showS;
    if (this.endAt > 0 && now >= this.endAt) {
      this.wind(now);
      if (!this.over) events.push({ type: 'round' });
    }
    return events;
  }

  /**
   * Neue Runde aufziehen. Reicht die Zeit nicht mehr, ist Schluss; nur wenn alle schlafen, dreht
   * die Uhr weiter bis zum Zeitlimit.
   */
  private wind(now: number): void {
    const { lapS, quicker, readyS, spread, showS } = UHR_RULES;
    const laps = lapS.map((lap) => lap * quicker ** (this.round + 1));
    const order = this.hands
      .map((_, place) => ({ place, luck: this.rng.next() }))
      .sort((a, b) => a.luck - b.luck);
    const [first = 0, second = 0, third = 0] = laps;
    const lead = first * (0.55 + this.rng.next() * 0.35);
    const startAt = now + readyS;
    const length = lead + first * spread * (this.hands.length - 1) + second + third;
    if (startAt + length + 0.4 + showS > this.clock.limitS && this.awake) {
      this.over = true;
      return;
    }
    this.awake = false;
    this.round++;
    this.laps = laps;
    this.startAt = startAt;
    this.endAt = 0;
    for (const [index, hand] of this.hands.entries()) {
      const pass = startAt + lead + first * spread * (order[index]?.place ?? 0);
      hand.passes = [pass, pass + second, pass + second + third];
      hand.stopped = null;
      hand.gained = 0;
      hand.lap = 0;
    }
  }
}
