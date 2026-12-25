/**
 * Logik von Skateboard-Hund (rein, MG-136): Jeder Hund rollt in seiner Halfpipe von Kante zu Kante.
 * An der Kante hebt er ab, A im richtigen Moment und gesammelter Schwung verlängern den Flug. In
 * der Luft dreht der Stick; bei der Landung zählt, wie gerade das Brett steht.
 */
import {
  LagTrim,
  MatchRules,
  gradeOf,
  wrapAngle,
  type Grade,
  type HighlightRule,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const PIPE_RULES = {
  /** Fahrt von Kante zu Kante (s). */
  rollS: 1.15,
  /** Flugzeit ohne alles, je Stufe Schwung und für den Absprung (s). */
  air: { base: 0.62, per: 0.16, good: 0.22, perfect: 0.4 },
  windows: { perfect: 0.09, good: 0.2 },
  maxFlow: 4,
  /** Drehung bei vollem Stick (rad/s) und wie schnell sie folgt (1/s). */
  spin: 8.6,
  spinPull: 14,
  /** So schief darf man landen (rad): sauber bzw. gerade noch. */
  clean: 0.38,
  shaky: 0.95,
  crashS: 1.1,
  /** Ohne Drehung zählt nur ein guter Absprung. */
  points: { clean: 3, shaky: 1, turn: 6, good: 1, perfect: 3 },
} as const;

const R = PIPE_RULES;

export type DogPhase = 'roll' | 'air' | 'crash';

export interface Dog {
  readonly slot: Slot;
  phase: DogPhase;
  /** Beginn und Ende der Phase (s). */
  since: number;
  until: number;
  /** Von welcher Seite er gerade kommt: −1 links, 1 rechts. */
  side: -1 | 1;
  stick: number;
  spinRate: number;
  /** Drehung im Flug (rad), 0 = Brett steht richtig. */
  turned: number;
  /** Schwung aus sauberen Landungen, 0 … `maxFlow`. */
  flow: number;
  pressedAt: number;
  /** Wie gut der Absprung zu diesem Flug war. */
  grade: Grade | null;
}

export type DogEvent =
  | { readonly type: 'jump'; readonly slot: Slot; readonly grade: Grade | null }
  | {
      readonly type: 'land';
      readonly slot: Slot;
      readonly turns: number;
      readonly clean: boolean;
      readonly points: number;
    }
  | { readonly type: 'crash'; readonly slot: Slot };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'dreh',
    min: 2,
    text: (n, c) => `${n} schafft ${c} Drehungen in einem Flug.`,
  },
  { kind: 'top', stat: 'bauch', min: 2, text: (n, c) => `${n} landet ${c}× auf dem Bauch.` },
];

export class DogLogic extends MatchRules<'dreh' | 'bauch'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly dogs: Dog[];
  private readonly trim = new LagTrim(1);

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.dogs = slots.map((slot) => ({
      ...{ slot, phase: 'roll', since: 0, until: 1.6, side: -1, stick: 0, spinRate: 0 },
      ...{ turned: 0, flow: 0, pressedAt: -9, grade: null },
    }));
  }

  dog(slot: Slot): Dog | undefined {
    return this.dogs.find((dog) => dog.slot === slot);
  }

  steer(slot: Slot, x: number): void {
    const dog = this.dog(slot);
    if (dog) dog.stick = Math.max(-1, Math.min(1, x));
  }

  /** A gilt für die nächste Kante, auch kurz nach dem Abheben noch. */
  press(slot: Slot): DogEvent | null {
    const dog = this.dog(slot);
    if (!dog || this.finished) return null;
    const now = this.clock.time;
    if (dog.phase === 'roll' && dog.pressedAt < dog.since) {
      dog.pressedAt = now;
      return null;
    }
    // Zu spät gedrückt, aber noch im Fenster: Der Flug wird nachträglich länger.
    if (dog.phase !== 'air' || dog.pressedAt >= 0) return null;
    const grade = gradeOf(this.trim.offset(slot, now, dog.since), R.windows);
    this.trim.learn(slot, now, dog.since);
    dog.pressedAt = now;
    if (grade) dog.until += R.air[grade];
    dog.grade = grade;
    return grade ? { type: 'jump', slot, grade } : null;
  }

  /** 0 an der Startkante, 1 an der nächsten (Fahrt oder Flug). */
  progress(dog: Dog): number {
    return Math.max(0, Math.min(1, (this.clock.time - dog.since) / (dog.until - dog.since)));
  }

  step(dt: number): DogEvent[] {
    if (this.finished) return [];
    const events: DogEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    for (const dog of this.dogs) {
      if (dog.phase === 'air') {
        dog.spinRate += (dog.stick * R.spin - dog.spinRate) * Math.min(1, R.spinPull * dt);
        dog.turned += dog.spinRate * dt;
      }
      if (now < dog.until) continue;
      if (dog.phase === 'roll') events.push(this.takeOff(dog));
      else if (dog.phase === 'air') events.push(this.land(dog));
      else this.roll(dog, R.rollS);
    }
    return events;
  }

  private roll(dog: Dog, seconds: number): void {
    const now = this.clock.time;
    Object.assign(dog, { phase: 'roll', since: now, until: now + seconds, turned: 0, spinRate: 0 });
  }

  private takeOff(dog: Dog): DogEvent {
    const { slot } = dog;
    const now = this.clock.time;
    const pressed = dog.pressedAt >= dog.since;
    const grade = pressed ? gradeOf(this.trim.offset(slot, dog.pressedAt, now), R.windows) : null;
    if (pressed) this.trim.learn(slot, dog.pressedAt, now);
    const extra = grade ? R.air[grade] : 0;
    // Viel zu früh gedrückt: Der Hund verstolpert den Absprung und verliert Schwung.
    if (pressed && !grade) dog.flow = Math.max(0, dog.flow - 1);
    const air = R.air.base + dog.flow * R.air.per + extra;
    Object.assign(dog, { phase: 'air', since: now, until: now + air, turned: 0, spinRate: 0 });
    dog.grade = grade;
    dog.side = dog.side === 1 ? -1 : 1;
    // Wer noch nicht gedrückt hat, darf es gleich nach der Kante noch tun.
    dog.pressedAt = pressed ? now : -9;
    return { type: 'jump', slot, grade };
  }

  private land(dog: Dog): DogEvent {
    const { slot } = dog;
    const off = Math.abs(wrapAngle(dog.turned));
    const turns = Math.round(Math.abs(dog.turned) / (Math.PI * 2));
    if (off > R.shaky) {
      dog.flow = 0;
      const now = this.clock.time;
      Object.assign(dog, { phase: 'crash', since: now, until: now + R.crashS });
      this.tally.count(slot, 'bauch');
      return { type: 'crash', slot };
    }
    const clean = off <= R.clean;
    // Mehrere Drehungen in einem Flug zählen mehr als einzeln.
    const tricks = (R.points.turn * turns * (turns + 1)) / 2;
    const neat = clean ? R.points.clean : R.points.shaky;
    const points = (turns > 0 ? neat + tricks : 0) + (dog.grade ? R.points[dog.grade] : 0);
    if (!clean) dog.flow = Math.max(0, dog.flow - 1);
    else if (turns > 0 || dog.grade) dog.flow = Math.min(R.maxFlow, dog.flow + 1);
    this.tally.peak(slot, 'dreh', turns);
    this.board.add(slot, points);
    this.roll(dog, R.rollS);
    return { type: 'land', slot, turns, clean, points };
  }
}
