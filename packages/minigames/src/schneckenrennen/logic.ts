/**
 * Logik von Schneckenrennen (rein, MG-081): Vier Salatbahnen, Vögel stürzen sich reihum auf die
 * Schnecken. Ihr Schatten zieht sich zusammen und zeigt so, wann es pickt. Manche drehen vorher ab.
 */
import {
  Deck,
  gapToLead,
  RaceRules,
  type HighlightRule,
  type Racer,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const SCHNECKEN_RULES = {
  course: 140,
  speed: 3.1,
  /** Anlaufen: So lange dauert es bis zum vollen Tempo. */
  rampS: 0.8,
  /** Pause zwischen zwei Anflügen insgesamt (Anfang, Ende) und Dauer der Vorwarnung. */
  gapS: [1.5, 0.75],
  warnS: [1.3, 2.1],
  /** Anteil der Vögel, die abdrehen, und wann im Anflug das passiert. */
  feint: 0.25,
  feintAt: 0.68,
  /** Ein Tipp auf B versteckt mindestens so lange. */
  tapS: 0.4,
  peck: { stunS: 1.7, back: 3 },
  /** Kullern: Weite bei knappem und bei frühem Einziehen, bis wann es knapp ist und Tempo. */
  roll: { late: 7.5, early: 1.8, lateS: 0.45, earlyS: 1.3, speed: 9 },
  /** Schleimspur: Wer hinten liegt, kriecht auf der Spur der anderen etwas leichter. */
  slime: { per: 0.012, max: 0.16 },
} as const;

export interface Snail extends Racer {
  crawling: boolean;
  /** B gehalten bzw. seit wann im Haus (−1 = draußen) und wie lange mindestens. */
  holding: boolean;
  hiddenAt: number;
  hideUntil: number;
  pace: number;
  stunUntil: number;
  /** So weit kullert das Haus noch. */
  rolling: number;
}

export interface Bird {
  readonly id: number;
  readonly slot: Slot;
  readonly from: number;
  readonly at: number;
  readonly feint: boolean;
}

export type SchneckenEvent =
  | { readonly type: 'shadow'; readonly slot: Slot; readonly bird: Bird }
  | { readonly type: 'hide' | 'peck' | 'feint' | 'finish'; readonly slot: Slot }
  | { readonly type: 'roll'; readonly slot: Slot; readonly far: boolean };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'knapp',
    min: 2,
    text: (n, c) => `${n} zieht ${c}× in letzter Sekunde ein.`,
  },
  { kind: 'top', stat: 'gepickt', min: 2, text: (n, c) => `${n} wird ${c}× gepickt.` },
];

export class SchneckenLogic extends RaceRules<'knapp' | 'gepickt'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly course = SCHNECKEN_RULES.course;
  readonly snails: Snail[];
  birds: Bird[] = [];
  private nextAt = 1.6;
  private count = 0;
  /** Reihum in zufälliger Folge. */
  private readonly targets: Deck<Slot>;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.targets = new Deck(slots, rng);
    this.snails = slots.map((slot) => ({
      ...{ slot, distance: 0, crawling: false, holding: false, hiddenAt: -1 },
      ...{ hideUntil: 0, pace: 0, stunUntil: 0, rolling: 0 },
    }));
  }

  snail(slot: Slot): Snail | undefined {
    return this.snails.find((snail) => snail.slot === slot);
  }

  crawl(slot: Slot, on: boolean): null {
    const snail = this.snail(slot);
    if (snail) snail.crawling = on;
    return null;
  }

  hide(slot: Slot, on: boolean): SchneckenEvent | null {
    const snail = this.snail(slot);
    if (!snail || this.finished) return null;
    snail.holding = on;
    const { time } = this.clock;
    if (!on || snail.hiddenAt >= 0 || time < snail.stunUntil) return null;
    Object.assign(snail, { hiddenAt: time, hideUntil: time + SCHNECKEN_RULES.tapS, pace: 0 });
    return { type: 'hide', slot };
  }

  step(dt: number): SchneckenEvent[] {
    if (this.finished) return [];
    const events: SchneckenEvent[] = [];
    this.clock.tick(dt);
    this.fly(events);
    for (const snail of this.snails) this.move(snail, dt);
    const winner = this.settle(this.snails);
    if (winner !== null) events.push({ type: 'finish', slot: winner });
    return events;
  }

  private move(snail: Snail, dt: number): void {
    const R = SCHNECKEN_RULES;
    const now = this.clock.time;
    if (snail.rolling > 0) {
      const part = Math.min(snail.rolling, R.roll.speed * dt);
      snail.rolling -= part;
      snail.distance += part;
      return;
    }
    if (now < snail.stunUntil) return;
    if (snail.hiddenAt >= 0) {
      if (snail.holding || now < snail.hideUntil) return;
      snail.hiddenAt = -1;
    }
    // Wer beim Aufwachen noch B hält, zieht sich gleich wieder ein.
    if (snail.holding) {
      snail.hiddenAt = now;
      return;
    }
    const target = snail.crawling ? 1 : 0;
    snail.pace += Math.max(-dt / 0.2, Math.min(dt / R.rampS, target - snail.pace));
    const slime = Math.min(R.slime.max, gapToLead(snail, this.snails) * R.slime.per);
    snail.distance += snail.pace * R.speed * (1 + slime) * dt;
  }

  private fly(events: SchneckenEvent[]): void {
    const R = SCHNECKEN_RULES;
    const now = this.clock.time;
    if (now >= this.nextAt) {
      const [slow, quick] = R.gapS;
      const share = 4 / this.slots.length;
      this.nextAt = now + (slow + (quick - slow) * this.clock.progress) * share;
      const slot = this.targets.draw();
      const at = now + R.warnS[0] + this.rng.next() * (R.warnS[1] - R.warnS[0]);
      const feint = this.rng.next() < R.feint;
      // Nie zwei Vögel über derselben Schnecke.
      if (!this.birds.some((bird) => bird.slot === slot)) {
        const bird = { id: this.count++, slot, from: now, at, feint };
        this.birds.push(bird);
        events.push({ type: 'shadow', slot, bird });
      }
    }
    for (const bird of this.birds.filter((bird) => now >= leavesAt(bird))) {
      events.push(bird.feint ? { type: 'feint', slot: bird.slot } : this.peck(bird, now));
    }
    this.birds = this.birds.filter((bird) => now < leavesAt(bird));
  }

  private peck({ slot }: Bird, now: number): SchneckenEvent {
    const { peck, roll } = SCHNECKEN_RULES;
    const snail = this.snail(slot);
    if (snail && snail.hiddenAt >= 0) {
      const early = (now - snail.hiddenAt - roll.lateS) / (roll.earlyS - roll.lateS);
      const share = Math.max(0, Math.min(1, early));
      snail.rolling = roll.late + (roll.early - roll.late) * share;
      const far = share === 0;
      if (far) this.tally.count(slot, 'knapp');
      return { type: 'roll', slot, far };
    }
    if (snail) {
      snail.stunUntil = now + peck.stunS;
      snail.pace = 0;
      snail.distance = Math.max(0, snail.distance - peck.back);
      this.tally.count(slot, 'gepickt');
    }
    return { type: 'peck', slot };
  }
}

/** Wann der Schatten verschwindet: beim Picken, bei einer Finte schon vorher. */
export function leavesAt({ at, feint, from }: Bird): number {
  return feint ? from + (at - from) * SCHNECKEN_RULES.feintAt : at;
}
