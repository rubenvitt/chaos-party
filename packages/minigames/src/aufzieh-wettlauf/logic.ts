/**
 * Logik von Aufzieh-Wettlauf (rein, MG-090): aufziehen (nur im Stand), loslassen, ausrollen. Die
 * Feder bricht bei jedem Aufziehen an einer anderen, verborgenen Stelle; ab `rattleFrom` rappelt
 * sie. Bergauf frisst die Feder schnell leer, und wer am Hang stehen bleibt, rollt zurück.
 */
import { gapToLead, RaceRules, type HighlightRule, type Racer } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const AUFZIEH_RULES = {
  course: 150,
  /** Aufziehen je s; 1 ist eine gut gespannte Feder. */
  wind: 0.5,
  rattleFrom: 0.86,
  breaks: [1, 1.5],
  brokenS: 1.7,
  /** Tempo: Grundtempo plus Anteil der Spannung. */
  speed: { base: 3, spring: 8 },
  /** Federverbrauch je Meter in der Ebene, bergauf und bergab. */
  drain: { flat: 0.045, up: 0.105, down: 0.012 },
  rollBack: 4.5,
  /** Hügel: Abstand, Länge bergauf und bergab, Höhe. */
  hill: { firstM: 9, everyM: 17, upM: [3.5, 6], downM: 4, slope: 0.4 },
  /** Bremsen: So viel Feder bleibt übrig. */
  keep: 0.6,
  /** So lange nach dem Start bremst A noch nicht (Doppeltipp). */
  graceS: 0.5,
  /** Aufholhilfe: Hinten zieht es sich leichter auf. */
  eager: { per: 0.006, max: 0.18 },
} as const;

const R = AUFZIEH_RULES;

export interface Hill {
  readonly from: number;
  readonly top: number;
  readonly to: number;
}

export interface Toy extends Racer {
  phase: 'steht' | 'zieht' | 'rennt' | 'rollt' | 'kaputt';
  spring: number;
  /** B ist unten: Es wird aufgezogen, sobald das Tier steht. */
  holding: boolean;
  /** Verborgene Bruchstelle dieses Aufziehens. */
  breakAt: number;
  repairedAt: number;
  startedAt: number;
  speed: number;
}

export interface AufziehEvent {
  readonly type: 'wind' | 'rattle' | 'break' | 'fixed' | 'go' | 'stop' | 'back' | 'finish';
  readonly slot: Slot;
}

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'bruch', min: 2, text: (n, c) => `${n} zerlegt ${c} Federn.` },
  { kind: 'top', stat: 'knapp', min: 2, text: (n, c) => `${n} hört ${c}× kurz vorm Knacken auf.` },
];

export class AufziehLogic extends RaceRules<'bruch' | 'knapp'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly course = R.course;
  readonly toys: Toy[];
  readonly hills: Hill[] = [];

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    const { firstM, everyM, upM, downM } = R.hill;
    for (let at = firstM; at < R.course - 12; at += everyM) {
      const from = at + rng.next() * 4;
      const top = from + upM[0] + rng.next() * (upM[1] - upM[0]);
      this.hills.push({ from, top, to: top + downM });
    }
    this.toys = slots.map((slot) => ({
      ...{ slot, distance: 0, phase: 'steht', holding: false, spring: 0 },
      ...{ breakAt: this.newBreak(), repairedAt: 0, startedAt: 0, speed: 0 },
    }));
  }

  toy(slot: Slot): Toy | undefined {
    return this.toys.find((toy) => toy.slot === slot);
  }

  /** Steigung an dieser Stelle: 1 bergauf, −1 bergab, 0 eben. */
  slopeAt(at: number): 1 | 0 | -1 {
    const hill = this.hills.find(({ from, to }) => at > from && at < to);
    if (!hill) return 0;
    return at < hill.top ? 1 : -1;
  }

  heightAt(at: number): number {
    const hill = this.hills.find(({ from, to }) => at > from && at < to);
    if (!hill) return 0;
    const { slope, downM } = R.hill;
    const top = (hill.top - hill.from) * slope;
    return at < hill.top ? (at - hill.from) * slope : (top * (hill.to - at)) / downM;
  }

  /** B: aufziehen, solange gehalten. Geht nur im Stand. */
  wind(slot: Slot, on: boolean): AufziehEvent | null {
    const toy = this.toy(slot);
    if (!toy || this.finished) return null;
    toy.holding = on;
    if (!on) {
      if (toy.phase === 'zieht') toy.phase = 'steht';
      return null;
    }
    if (toy.phase !== 'steht') return null;
    toy.phase = 'zieht';
    return { type: 'wind', slot };
  }

  /** A: loslassen. Im Lauf ist es die Bremse, ein Rest der Feder bleibt gespannt. */
  release(slot: Slot): AufziehEvent | null {
    const toy = this.toy(slot);
    if (!toy || this.finished) return null;
    const now = this.clock.time;
    if (toy.phase === 'rennt' && this.slopeAt(toy.distance) === 0) {
      if (now < toy.startedAt + R.graceS) return null;
      Object.assign(toy, { phase: 'steht', spring: toy.spring * R.keep, speed: 0 });
      return { type: 'stop', slot };
    }
    if ((toy.phase !== 'steht' && toy.phase !== 'zieht') || toy.spring <= 0) return null;
    if (toy.breakAt - toy.spring < 0.08) this.tally.count(slot, 'knapp');
    // Zum nächsten Aufziehen muss B neu gedrückt werden.
    Object.assign(toy, { phase: 'rennt', startedAt: now, holding: false });
    toy.breakAt = this.newBreak();
    return { type: 'go', slot };
  }

  step(dt: number): AufziehEvent[] {
    if (this.finished) return [];
    const events: AufziehEvent[] = [];
    this.clock.tick(dt);
    for (const toy of this.toys) this.stepToy(toy, dt, events);
    const winner = this.settle(this.toys);
    if (winner !== null) events.push({ type: 'finish', slot: winner });
    return events;
  }

  private stepToy(toy: Toy, dt: number, events: AufziehEvent[]): void {
    const { slot } = toy;
    const now = this.clock.time;
    if (toy.phase === 'steht' && toy.holding) {
      const event = this.wind(slot, true);
      if (event) events.push(event);
    }
    if (toy.phase === 'kaputt' && now >= toy.repairedAt) {
      toy.phase = 'steht';
      events.push({ type: 'fixed', slot });
    } else if (toy.phase === 'zieht') {
      const eager = Math.min(R.eager.max, gapToLead(toy, this.toys) * R.eager.per);
      const before = toy.spring;
      toy.spring += R.wind * (1 + eager) * dt;
      if (before < R.rattleFrom && toy.spring >= R.rattleFrom)
        events.push({ type: 'rattle', slot });
      if (toy.spring < toy.breakAt) return;
      Object.assign(toy, { phase: 'kaputt', spring: 0, breakAt: this.newBreak() });
      toy.repairedAt = now + R.brokenS;
      this.tally.count(slot, 'bruch');
      events.push({ type: 'break', slot });
    } else if (toy.phase === 'rennt') this.run(toy, dt, events);
    else if (toy.phase === 'rollt') {
      const way = this.slopeAt(toy.distance);
      toy.distance -= way * R.rollBack * dt;
      if (this.slopeAt(toy.distance) !== way) toy.phase = 'steht';
    }
  }

  private run(toy: Toy, dt: number, events: AufziehEvent[]): void {
    const { slot } = toy;
    const slope = this.slopeAt(toy.distance);
    const { flat, up, down } = R.drain;
    toy.speed = R.speed.base + R.speed.spring * Math.min(1.1, toy.spring);
    const metres = toy.speed * dt;
    toy.distance += metres;
    toy.spring -= metres * (slope > 0 ? up : slope < 0 ? down : flat);
    if (toy.spring > 0) return;
    // Am Hang geht es weiter: bergauf zurück ins Tal, bergab hinunter.
    Object.assign(toy, { spring: 0, speed: 0, phase: slope === 0 ? 'steht' : 'rollt' });
    events.push({ type: slope > 0 ? 'back' : 'stop', slot });
  }

  private newBreak(): number {
    const [low, high] = R.breaks;
    return low + this.rng.next() * (high - low);
  }
}
