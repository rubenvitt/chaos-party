/**
 * Logik von Ballon-Ballast (rein, MG-105): Ballons pendeln über die Wiese und kreuzen einander.
 * Jeder Sack weniger hebt den Ballon, oben sammelt er schneller. Gezählt wird nach der Landung. Die
 * Gewitterwolke sackt angekündigt ab und steigt wieder; wer dann drinsteckt, verliert alles.
 */
import { MatchRules, RiskBank, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const BALLON_RULES = {
  bags: 5,
  /** Schwebehöhe mit allen Säcken und Zuwachs je abgeworfenem Sack. */
  baseH: 1.6,
  bagH: 1.65,
  /** Wie schnell der Ballon seiner Schwebehöhe folgt (1/s) und höchstens steigt. */
  follow: 1.1,
  rise: 3,
  sink: 4.6,
  /** Sterne je Sekunde: `rate` × Höhe^`power`. */
  rate: 0.2,
  power: 1.7,
  loadS: 0.8,
  dropWaitS: 0.4,
  fallS: 1.7,
  /** Pendeln: halbe Breite, Abstand der Mitten, Kreisfrequenz. */
  sway: 2.5,
  gap: 3.3,
  swaySpeed: 0.42,
  /** Wolke: oben, nach dem Absacken, Vorwarnung, Sinkzeit, wie lange sie hängt, Pause. */
  cloudTop: 11.5,
  cloudLow: [3.6, 7],
  warnS: 1.25,
  sackS: 0.8,
  hangS: [2, 3.4],
  gapS: [2.6, 6],
  bagSpeed: 7.5,
  hitX: 0.85,
  /** Ein Sack drückt so weit nach unten und kostet diesen Anteil. */
  dent: 2.2,
  dentShare: 0.3,
  finaleS: 12,
} as const;
const R = BALLON_RULES;

export interface Balloon {
  readonly slot: Slot;
  readonly home: number;
  readonly phase: number;
  x: number;
  h: number;
  bags: number;
  /** Am Boden bis `readyAt`, im Flug, auf dem Weg nach unten oder geplatzt. */
  state: 'boden' | 'flug' | 'landen' | 'geplatzt';
  readyAt: number;
  hitUntil: number;
}

export interface Bag {
  readonly id: number;
  readonly from: Slot;
  readonly x: number;
  h: number;
}

export type BallonEvent =
  | { readonly type: 'drop' | 'sink' | 'start'; readonly balloon: Balloon }
  | { readonly type: 'landed'; readonly balloon: Balloon; readonly amount: number }
  | { readonly type: 'zap'; readonly balloon: Balloon; readonly lost: number }
  | { readonly type: 'hit'; readonly balloon: Balloon; readonly from: Slot }
  | { readonly type: 'thud'; readonly bag: Bag }
  | { readonly type: 'warn' | 'sack' };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'blitz', min: 2, text: (name, n) => `${name} fliegt ${n}× ins Gewitter.` },
  {
    kind: 'top',
    stat: 'sack',
    min: 2,
    text: (name, n) => `${name} trifft ${n}× mit dem Sandsack.`,
  },
  { kind: 'top', stat: 'fuhre', min: 25, text: (name, n) => `${name} landet mit ${n} Sternen.` },
];

export class BallonLogic extends MatchRules<'blitz' | 'sack' | 'fuhre'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly bank: RiskBank;
  readonly balloons: Balloon[];
  readonly bags: Bag[] = [];
  cloud: number = R.cloudTop;
  /** Angekündigtes Absacken: ab wann und wie tief. */
  sack: { readonly at: number; readonly low: number; readonly until: number } | null = null;
  /** Bruchteile, bis ein ganzer Stern voll ist. */
  private readonly dust = new Map<Slot, number>();
  private nextSack: number;
  private serial = 1;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, R.finaleS);
    this.bank = new RiskBank(slots, this.board);
    this.nextSack = 4 + this.between([0, 2]);
    this.balloons = slots.map((slot, index) => {
      const home = (index - (slots.length - 1) / 2) * R.gap;
      const phase = index * 2.2;
      const x = home + Math.sin(phase) * R.sway;
      const start = { bags: R.bags, state: 'flug' as const, readyAt: 0, hitUntil: 0 };
      return { slot, home, phase, x, h: 0, ...start };
    });
  }

  balloon(slot: Slot): Balloon | undefined {
    return this.balloons.find((balloon) => balloon.slot === slot);
  }

  /** Sterne je Sekunde in dieser Höhe. */
  rateAt(h: number): number {
    return R.rate * h ** R.power * (this.clock.finale ? 2 : 1);
  }

  /** Höhe, auf die der Ballon mit dieser Ladung steigt. */
  hover(bags: number): number {
    return R.baseH + (R.bags - bags) * R.bagH;
  }

  drop(slot: Slot): BallonEvent | null {
    const balloon = this.balloon(slot);
    const now = this.clock.time;
    if (balloon?.state !== 'flug' || this.finished) return null;
    if (balloon.bags === 0 || now < balloon.readyAt) return null;
    balloon.bags--;
    balloon.readyAt = now + R.dropWaitS;
    this.bags.push({ id: this.serial++, from: slot, x: balloon.x, h: balloon.h - 0.4 });
    return { type: 'drop', balloon };
  }

  land(slot: Slot): BallonEvent | null {
    const balloon = this.balloon(slot);
    if (balloon?.state !== 'flug' || this.finished || balloon.h < 0.6) return null;
    balloon.state = 'landen';
    return { type: 'sink', balloon };
  }

  step(dt: number): BallonEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: BallonEvent[] = [];
    this.weather(now, dt, events);
    for (const balloon of this.balloons) this.fly(balloon, now, dt, events);
    this.fall(now, dt, events);
    return events;
  }

  private weather(now: number, dt: number, events: BallonEvent[]): void {
    const { sack } = this;
    if (!sack) {
      this.cloud = Math.min(R.cloudTop, this.cloud + 2.4 * dt);
      if (now < this.nextSack) return;
      const at = now + R.warnS;
      this.sack = { at, low: this.between(R.cloudLow), until: at + this.between(R.hangS) };
      events.push({ type: 'warn' });
      return;
    }
    if (now < sack.at) return;
    if (now - dt < sack.at) events.push({ type: 'sack' });
    this.cloud = Math.max(sack.low, this.cloud - ((R.cloudTop - 3.6) / R.sackS) * dt);
    if (now < sack.until) return;
    this.sack = null;
    this.nextSack = now + this.between(R.gapS);
  }

  private fly(balloon: Balloon, now: number, dt: number, events: BallonEvent[]): void {
    const { slot } = balloon;
    if (balloon.state === 'boden' || balloon.state === 'geplatzt') {
      balloon.h = Math.max(0, balloon.h - 9 * dt);
      if (now < balloon.readyAt) return;
      Object.assign(balloon, { state: 'flug', bags: R.bags, h: 0 });
      events.push({ type: 'start', balloon });
    }
    balloon.x = balloon.home + Math.sin(now * R.swaySpeed + balloon.phase) * R.sway;
    if (balloon.state === 'landen') {
      balloon.h = Math.max(0, balloon.h - R.sink * dt);
      if (balloon.h === 0) {
        const amount = this.bank.bank(slot);
        this.tally.peak(slot, 'fuhre', amount);
        Object.assign(balloon, { state: 'boden', readyAt: now + R.loadS });
        events.push({ type: 'landed', balloon, amount });
      }
    } else {
      const climb = (this.hover(balloon.bags) - balloon.h) * R.follow;
      balloon.h += Math.max(-R.sink, Math.min(R.rise, climb)) * dt;
      const dust = (this.dust.get(slot) ?? 0) + this.rateAt(balloon.h) * dt;
      const whole = Math.floor(dust);
      this.dust.set(slot, dust - whole);
      if (whole > 0) this.bank.add(slot, whole);
    }
    // Der Korb hängt darunter, getroffen ist, wer mit der Hülle in der Wolke steckt.
    if (balloon.h <= this.cloud) return;
    const lost = this.bank.bust(slot);
    this.tally.count(slot, 'blitz');
    Object.assign(balloon, { state: 'geplatzt', readyAt: now + R.fallS });
    events.push({ type: 'zap', balloon, lost });
  }

  private fall(now: number, dt: number, events: BallonEvent[]): void {
    for (const bag of [...this.bags]) {
      const before = bag.h;
      bag.h -= R.bagSpeed * dt;
      const hit = this.balloons.find((balloon) => {
        if (balloon.slot === bag.from || balloon.h < 0.6 || balloon.state === 'geplatzt')
          return false;
        const top = balloon.h + 0.9;
        return Math.abs(balloon.x - bag.x) < R.hitX && before >= top && bag.h < top;
      });
      if (!hit && bag.h > 0) continue;
      this.bags.splice(this.bags.indexOf(bag), 1);
      if (!hit) {
        events.push({ type: 'thud', bag });
        continue;
      }
      this.bank.bust(hit.slot, R.dentShare);
      hit.h = Math.max(0.6, hit.h - R.dent);
      hit.hitUntil = now + 0.6;
      this.tally.count(bag.from, 'sack');
      events.push({ type: 'hit', balloon: hit, from: bag.from });
    }
  }

  private between([min, max]: readonly [number, number]): number {
    return min + this.rng.next() * (max - min);
  }
}
