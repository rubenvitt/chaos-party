/**
 * Logik von Fassläufer (rein, MG-210): Jeder rollt auf seiner Bahn auf einer Tonne bergab. Sie wird
 * von allein schneller, jeder Schritt bremst. Vorn treibt die nächste Tonne: Ist sie nah genug, wird
 * aus dem Schritt ein Sprung. Wer auffährt oder zu schnell wird, landet im Bach. Alle Bahnen haben
 * dieselben Abstände.
 */
import { gapToLead, RaceRules, type HighlightRule, type Racer } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const FASS_RULES = {
  course: 330,
  /** Tempo zunehmend (m/s²), beim Start und die Grenze, ab der es einen herunterhaut. */
  pull: 2.3,
  start: 4,
  slipAt: 9,
  warnFrom: 7.6,
  /** Ein Schritt nimmt so viel Tempo weg, langsamer als `slow` wird die Tonne nicht. */
  step: 1.5,
  slow: 2.6,
  /** Die nächste Tonne treibt gemächlich und liegt so weit vorn. */
  drift: 2.2,
  gapM: [9, 16],
  /** Abstand der Tonnen: ab hier springt man, ab hier ist es knapp, hier kracht es. */
  reach: 3.6,
  tight: 1.7,
  crash: 1,
  airS: 0.32,
  /** Tempo nach der Landung, bei weitem und bei knappem Sprung. */
  landing: { far: 3.8, tight: 6.2 },
  wetS: 1.2,
  /** Aufholhilfe: Hinten strömt der Bach etwas stärker. */
  stream: { per: 0.025, max: 0.4 },
} as const;

const R = FASS_RULES;

export interface Rider extends Racer {
  /** Sitzt noch am Start, bis zum ersten Knopfdruck. */
  resting: boolean;
  speed: number;
  /** Abstand zur nächsten Tonne und ihre laufende Nummer. */
  gap: number;
  barrel: number;
  /** Sprung: bis wann, mit welchem Tempo man landet. */
  airUntil: number;
  landing: number;
  wetUntil: number;
}

export type FassEvent =
  | { readonly type: 'step' | 'hop' | 'slip' | 'crash'; readonly slot: Slot }
  | { readonly type: 'back' | 'finish'; readonly slot: Slot }
  | { readonly type: 'land'; readonly slot: Slot; readonly tight: boolean };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'knapp', min: 4, text: (n, c) => `${n} springt ${c}× haarscharf.` },
  { kind: 'top', stat: 'nass', min: 2, text: (n, c) => `${n} nimmt ${c}× ein Bad im Bach.` },
];

export class FassLogic extends RaceRules<'knapp' | 'nass'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly course = R.course;
  readonly riders: Rider[];
  /** Abstände der Tonnen, für alle gleich. */
  readonly gaps: number[] = [];

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    const [near, far] = R.gapM;
    for (let n = 0; n < 80; n++) this.gaps.push(near + rng.next() * (far - near));
    this.riders = slots.map((slot) => ({
      ...{ slot, distance: 0, resting: true, speed: R.start, gap: this.gapOf(0), barrel: 0 },
      ...{ airUntil: 0, landing: 0, wetUntil: 0 },
    }));
  }

  rider(slot: Slot): Rider | undefined {
    return this.riders.find((rider) => rider.slot === slot);
  }

  inWater({ wetUntil }: Rider): boolean {
    return wetUntil > 0;
  }

  inAir({ airUntil }: Rider): boolean {
    return airUntil > 0;
  }

  /** Reicht ein Sprung jetzt? */
  inReach(rider: Rider): boolean {
    return !this.inWater(rider) && !this.inAir(rider) && rider.gap <= R.reach;
  }

  /** A: ein Schritt gegen die Rollrichtung, in Reichweite der nächsten Tonne der Absprung. */
  press(slot: Slot): FassEvent | null {
    const rider = this.rider(slot);
    if (!rider || this.finished || this.inAir(rider) || this.inWater(rider)) return null;
    if (rider.resting) {
      // Der erste Druck stößt nur ab.
      rider.resting = false;
      return null;
    }
    if (this.inReach(rider)) return this.hop(rider);
    rider.speed = Math.max(R.slow, rider.speed - R.step);
    return { type: 'step', slot };
  }

  private hop(rider: Rider): FassEvent {
    const { slot } = rider;
    const { far, tight } = R.landing;
    const share = Math.min(1, (R.reach - rider.gap) / (R.reach - R.tight));
    rider.landing = far + (tight - far) * share;
    if (share === 1) this.tally.count(slot, 'knapp');
    rider.airUntil = this.clock.time + R.airS;
    // Der Flug legt den Abstand zurück.
    rider.speed = rider.gap / R.airS;
    return { type: 'hop', slot };
  }

  step(dt: number): FassEvent[] {
    if (this.finished) return [];
    const events: FassEvent[] = [];
    this.clock.tick(dt);
    for (const rider of this.riders) this.roll(rider, dt, events);
    const winner = this.settle(this.riders);
    if (winner !== null) events.push({ type: 'finish', slot: winner });
    return events;
  }

  private roll(rider: Rider, dt: number, events: FassEvent[]): void {
    const { slot } = rider;
    const now = this.clock.time;
    if (rider.resting) return;
    if (this.inWater(rider)) {
      if (now < rider.wetUntil) return;
      Object.assign(rider, { wetUntil: 0, speed: R.start, gap: R.gapM[0] });
      events.push({ type: 'back', slot });
    }
    if (this.inAir(rider)) {
      rider.distance += rider.speed * dt;
      if (now < rider.airUntil) return;
      const tight = rider.landing === R.landing.tight;
      const barrel = rider.barrel + 1;
      const gap = this.gapOf(barrel);
      Object.assign(rider, { airUntil: 0, speed: rider.landing, barrel, gap });
      events.push({ type: 'land', slot, tight });
      return;
    }
    const stream = 1 + Math.min(R.stream.max, gapToLead(rider, this.riders) * R.stream.per);
    rider.speed += R.pull * dt;
    rider.distance += rider.speed * stream * dt;
    rider.gap -= (rider.speed - R.drift) * dt;
    if (rider.gap <= R.crash) events.push(this.dunk(rider, 'crash'));
    else if (rider.speed > R.slipAt) events.push(this.dunk(rider, 'slip'));
  }

  private dunk(rider: Rider, type: 'slip' | 'crash'): FassEvent {
    rider.wetUntil = this.clock.time + R.wetS;
    this.tally.count(rider.slot, 'nass');
    return { type, slot: rider.slot };
  }

  private gapOf(barrel: number): number {
    return this.gaps[barrel % this.gaps.length] ?? R.gapM[0];
  }
}
