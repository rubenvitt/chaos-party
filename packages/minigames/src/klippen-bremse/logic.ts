/**
 * Logik von Klippen-Bremse (rein, MG-107): fünf gleich lange Läufe auf die Tischkante zu. Alle fahren
 * dasselbe Tempo über dieselben Flecken. Gebremst wird, solange A gehalten ist; stehen heißt fertig.
 * Je näher an der Kante, desto mehr zählt es, spätere Läufe zählen mehr.
 */
import { MatchRules, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const BREMS_RULES = {
  runs: 5,
  /** Ein Lauf: Aufziehen, Fahren, Nachsehen. Zusammen immer gleich lang. */
  readyS: 1.4,
  runS: 8.4,
  showAt: 6.6,
  /** Die Kante liegt bei 0, gestartet wird so weit davor. */
  startAt: [17, 21],
  /** Tempo je Lauf (m/s) samt Streuung. */
  speeds: [5, 5.9, 6.8, 7.7, 8.6],
  jitter: 0.5,
  brake: 9,
  /** Butter bremst kaum, Krümel bremsen stark. */
  butter: 0.4,
  crumbs: 1.7,
  /** Ohne Bremse rollt das Auto kaum langsamer. */
  roll: 0.12,
  /** Punkte: volle Punktzahl an der Kante, ab `far` nichts mehr. */
  full: 20,
  far: 4.2,
  bonus: 6,
  weights: [1, 1, 1.5, 2, 2.5],
  /** Ab hier rutscht der Wagen über die Kante. */
  edge: 0,
  fallS: 0.9,
} as const;
const R = BREMS_RULES;

export interface Patch {
  readonly from: number;
  readonly to: number;
  readonly kind: 'butter' | 'crumbs';
}

export interface Car {
  readonly slot: Slot;
  /** Lage der Stoßstange: negativ vor der Kante, positiv darüber hinaus. */
  at: number;
  speed: number;
  braking: boolean;
  state: 'bereit' | 'rollt' | 'steht' | 'fällt';
  fellAt: number;
  points: number;
}

export type BremsEvent =
  | { readonly type: 'run' | 'go'; readonly run: number }
  | { readonly type: 'brake' | 'stop' | 'fall'; readonly car: Car }
  | { readonly type: 'result'; readonly best: readonly Slot[] };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'fall', min: 2, text: (name, n) => `${name} fliegt ${n}× vom Tisch.` },
  {
    kind: 'top',
    stat: 'haar',
    min: 1,
    text: (name) => `${name} hält eine Haaresbreite vor der Kante.`,
  },
  { kind: 'top', stat: 'best', min: 2, text: (name, n) => `${name} ist ${n}× am nächsten dran.` },
];

export class BremsLogic extends MatchRules<'fall' | 'haar' | 'best'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly cars: Car[];
  run = 0;
  phase: 'bereit' | 'fahrt' | 'schau' = 'bereit';
  patches: readonly Patch[] = [];
  start = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, R.runS);
    this.cars = slots.map((slot) => {
      return { slot, at: 0, speed: 0, braking: false, state: 'bereit', fellAt: 0, points: 0 };
    });
    this.lineUp();
  }

  car(slot: Slot): Car | undefined {
    return this.cars.find((car) => car.slot === slot);
  }

  /** Zeit seit Beginn des Laufs. */
  get runTime(): number {
    return this.clock.time - this.run * R.runS;
  }

  setBrake(slot: Slot, on: boolean): BremsEvent | null {
    const car = this.car(slot);
    if (!car || this.finished) return null;
    const fresh = on && !car.braking;
    car.braking = on;
    return fresh && car.state === 'rollt' ? { type: 'brake', car } : null;
  }

  /** Bremskraft (m/s²) an dieser Stelle. */
  gripAt(at: number): number {
    const patch = this.patches.find(({ from, to }) => at >= from && at < to);
    return R.brake * (patch ? R[patch.kind] : 1);
  }

  /** Wo der Wagen steht, wenn ab `at` durchgebremst wird (Bots und Bremsspur). */
  stopsAt(at: number, speed: number): number {
    const dt = 1 / 60;
    let [x, v] = [at, speed];
    while (v > 0 && x < 3) {
      v -= this.gripAt(x) * dt;
      x += Math.max(0, v) * dt;
    }
    return x;
  }

  step(dt: number): BremsEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: BremsEvent[] = [];
    if (this.phase === 'bereit' && this.runTime >= R.readyS) {
      this.phase = 'fahrt';
      for (const car of this.cars) car.state = 'rollt';
      events.push({ type: 'go', run: this.run });
    }
    if (this.phase === 'fahrt') {
      for (const car of this.cars) this.drive(car, now, dt, events);
      if (this.runTime >= R.showAt) events.push(this.judge());
    }
    if (this.phase === 'schau' && this.runTime >= R.runS && this.run + 1 < R.runs) {
      this.run++;
      this.lineUp();
      events.push({ type: 'run', run: this.run });
    }
    return events;
  }

  private drive(car: Car, now: number, dt: number, events: BremsEvent[]): void {
    if (car.state === 'fällt') car.at += car.speed * dt;
    if (car.state !== 'rollt') return;
    car.speed -= (car.braking ? this.gripAt(car.at) : R.roll) * dt;
    if (car.speed <= 0) {
      Object.assign(car, { speed: 0, state: 'steht' });
      events.push({ type: 'stop', car });
      return;
    }
    car.at += car.speed * dt;
    if (car.at <= R.edge) return;
    Object.assign(car, { state: 'fällt', fellAt: now });
    this.tally.count(car.slot, 'fall');
    events.push({ type: 'fall', car });
  }

  private judge(): BremsEvent {
    this.phase = 'schau';
    // Wer noch rollt, hat auch gleich ausgerollt: Er zählt dort, wo er gerade ist.
    const safe = this.cars.filter(({ state }) => state !== 'fällt');
    const nearest = Math.max(...safe.map(({ at }) => at));
    const best = safe.filter(({ at }) => at > nearest - 0.02 && at > -R.far);
    const weight = R.weights[this.run] ?? 1;
    for (const car of this.cars) {
      car.points = 0;
      if (!safe.includes(car)) continue;
      car.state = 'steht';
      const close = Math.max(0, 1 + car.at / R.far);
      car.points = Math.round((R.full * close ** 2 + (best.includes(car) ? R.bonus : 0)) * weight);
      this.board.add(car.slot, car.points);
      if (best.includes(car)) this.tally.count(car.slot, 'best');
      if (car.at > -0.15) this.tally.count(car.slot, 'haar');
    }
    return { type: 'result', best: best.map(({ slot }) => slot) };
  }

  private lineUp(): void {
    this.phase = 'bereit';
    const { rng } = this;
    const [near, wide] = R.startAt;
    this.start = -(near + rng.next() * (wide - near));
    const speed = (R.speeds[this.run] ?? 8) + (rng.next() * 2 - 1) * R.jitter;
    for (const car of this.cars) {
      Object.assign(car, { at: this.start, speed, state: 'bereit', points: 0 });
    }
    // Der erste Lauf ist sauber, danach liegen die Flecken dort, wo gebremst wird.
    const kinds: readonly Patch['kind'][] =
      rng.next() < 0.5 ? ['butter', 'crumbs'] : ['crumbs', 'butter'];
    const from = -7 + rng.next() * 1.5;
    this.patches =
      this.run === 0
        ? []
        : kinds.slice(0, this.run === 1 ? 1 : 2).map((kind, index) => {
            const start = from + index * (2.2 + rng.next() * 0.8);
            return { kind, from: start, to: start + 1.1 + rng.next() * 0.7 };
          });
  }
}
