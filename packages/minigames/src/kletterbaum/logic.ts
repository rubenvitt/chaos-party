/**
 * Logik von Kletterbaum (rein, MG-084): Alle klettern am selben Stamm. Klettern kostet Kraft, auf
 * einem Ast kommt sie zurück. Wem sie ausgeht, der rutscht bis zum nächsten Ast unter sich. Wer zu
 * weit zurückfällt, wird mitgezogen (`pullAlong`), damit alle im Bild bleiben.
 */
import { pullAlong, RaceRules, type HighlightRule, type Racer } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const KLETTER_RULES = {
  course: 100,
  halfX: 5.2,
  speed: 3.4,
  /** Kraft je s: beim Klettern, beim Festhalten, auf dem Ast (Gewinn). */
  tire: 0.2,
  cling: 0.05,
  rest: 0.62,
  branch: {
    /** Abstand der Äste nach oben und wie nah man sein muss. */
    everyM: [2.4, 3.6],
    reachX: 1,
    reachY: 0.55,
    /** So lange trägt ein dünner Ast. */
    thinS: 1.1,
    thinShare: 0.55,
  },
  nuts: { everyS: [3.2, 5], warnS: 1.2, halfX: 1.1, back: 4, stunS: 0.7, lastS: 0.7 },
  slideSpeed: 9,
  maxGap: 9,
} as const;

const R = KLETTER_RULES;

export interface Branch {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly thin: boolean;
  /** Dünn: bricht dann (0 = noch niemand drauf). */
  breaksAt: number;
  broken: boolean;
}

export interface Climber extends Racer {
  x: number;
  stick: { x: number; y: number };
  power: number;
  clinging: boolean;
  /** Rutscht ab, bis zu dieser Höhe. */
  slideTo: number | null;
  stunUntil: number;
  /** Ast, auf dem man gerade sitzt. */
  on: Branch | null;
}

export interface NutFall {
  readonly id: number;
  readonly x: number;
  readonly from: number;
  readonly at: number;
}

export type KletterEvent =
  | { readonly type: 'warn' | 'nuts'; readonly fall: NutFall }
  | { readonly type: 'rest' | 'tired' | 'hit' | 'held' | 'finish'; readonly slot: Slot }
  | { readonly type: 'snap'; readonly branch: Branch };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'nuss', min: 2, text: (n, c) => `${n} fängt ${c}× Nüsse mit dem Kopf.` },
  { kind: 'top', stat: 'platt', min: 2, text: (n, c) => `${n} geht ${c}× die Puste aus.` },
];

export class KletterLogic extends RaceRules<'nuss' | 'platt'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly course = R.course;
  readonly climbers: Climber[];
  readonly branches: Branch[] = [];
  falls: NutFall[] = [];
  private nextNuts = 2.5;
  private count = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    const between = ([low, high]: readonly [number, number]) => low + rng.next() * (high - low);
    let side = rng.next() < 0.5 ? -1 : 1;
    for (let y = 4; y < R.course - 1; y += between(R.branch.everyM)) {
      const thin = rng.next() < R.branch.thinShare;
      if (!thin) side = -side;
      const x = thin ? (rng.next() * 2 - 1) * 2.6 : side * (3.4 + rng.next() * 1.2);
      this.branches.push({ id: this.branches.length, x, y, thin, breaksAt: 0, broken: false });
    }
    this.climbers = slots.map((slot, index) => ({
      ...{ slot, distance: 0, x: (index - (slots.length - 1) / 2) * 2, stick: { x: 0, y: 0 } },
      ...{ power: 1, clinging: false, slideTo: null, stunUntil: 0, on: null },
    }));
  }

  climber(slot: Slot): Climber | undefined {
    return this.climbers.find((climber) => climber.slot === slot);
  }

  steer(slot: Slot, x: number, y: number): void {
    const climber = this.climber(slot);
    if (climber) climber.stick = { x, y };
  }

  cling(slot: Slot, on: boolean): void {
    const climber = this.climber(slot);
    if (climber) climber.clinging = on;
  }

  /** Der Ast in Griffweite, bei mehreren der nächste. */
  branchNear({ x, distance }: Pick<Climber, 'x' | 'distance'>): Branch | null {
    const { reachX, reachY } = R.branch;
    return (
      this.branches.find(
        (branch) =>
          !branch.broken &&
          Math.abs(branch.y - distance) <= reachY &&
          Math.abs(branch.x - x) <= reachX,
      ) ?? null
    );
  }

  step(dt: number): KletterEvent[] {
    if (this.finished) return [];
    const events: KletterEvent[] = [];
    this.clock.tick(dt);
    this.stepNuts(events);
    for (const climber of this.climbers) this.move(climber, dt, events);
    for (const branch of this.branches) {
      if (branch.broken || branch.breaksAt === 0 || this.clock.time < branch.breaksAt) continue;
      branch.broken = true;
      events.push({ type: 'snap', branch });
    }
    for (const climber of this.climbers) {
      if (pullAlong(climber, this.climbers, R.maxGap)) climber.slideTo = null;
    }
    const winner = this.settle(this.climbers);
    if (winner !== null) events.push({ type: 'finish', slot: winner });
    return events;
  }

  private move(climber: Climber, dt: number, events: KletterEvent[]): void {
    const now = this.clock.time;
    const { slot, stick } = climber;
    if (climber.slideTo !== null) {
      climber.on = null;
      climber.distance = Math.max(climber.slideTo, climber.distance - R.slideSpeed * dt);
      if (climber.distance <= climber.slideTo) climber.slideTo = null;
      return;
    }
    if (now < climber.stunUntil) return;
    const moving = Math.hypot(stick.x, stick.y) > 0.25;
    if (climber.clinging) {
      climber.on = null;
      climber.power -= R.cling * dt;
    } else if (moving) {
      climber.on = null;
      climber.power -= R.tire * dt;
      climber.x = Math.max(-R.halfX, Math.min(R.halfX, climber.x + stick.x * R.speed * dt));
      climber.distance = Math.max(0, climber.distance + stick.y * R.speed * dt);
    } else {
      const ground = climber.distance < 0.2;
      const branch = this.branchNear(climber);
      if (branch && climber.on !== branch) {
        climber.on = branch;
        if (branch.thin && branch.breaksAt === 0) branch.breaksAt = now + R.branch.thinS;
        events.push({ type: 'rest', slot });
      } else if (!branch) climber.on = null;
      climber.power += (branch || ground ? R.rest : -R.cling) * dt;
    }
    climber.power = Math.min(1, climber.power);
    if (climber.power > 0) return;
    this.tally.count(slot, 'platt');
    this.slide(climber, climber.distance - 1.5);
    climber.power = 0.35;
    events.push({ type: 'tired', slot });
  }

  /** Rutscht bis zum nächsten dicken Ast unter `below`, höchstens ein paar Meter. */
  private slide(climber: Climber, below: number): void {
    const holds = this.branches.filter(({ y, thin }) => !thin && y <= below).map(({ y }) => y);
    climber.slideTo = Math.max(0, below - 4, ...holds.slice(-1));
  }

  private stepNuts(events: KletterEvent[]): void {
    const { nuts } = R;
    const now = this.clock.time;
    if (now >= this.nextNuts) {
      this.nextNuts = now + nuts.everyS[0] + this.rng.next() * (nuts.everyS[1] - nuts.everyS[0]);
      // Das Eichhörnchen zielt auf irgendwen, nicht auf den Ersten.
      const x = this.rng.pick(this.climbers).x;
      const fall = { id: this.count++, x, from: now, at: now + nuts.warnS };
      this.falls.push(fall);
      events.push({ type: 'warn', fall });
    }
    for (const fall of this.falls) {
      if (now < fall.at || now - 1 / 60 >= fall.at) continue;
      events.push({ type: 'nuts', fall });
      for (const climber of this.climbers) {
        if (Math.abs(climber.x - fall.x) > nuts.halfX || climber.slideTo !== null) continue;
        const held = climber.clinging;
        events.push({ type: held ? 'held' : 'hit', slot: climber.slot });
        if (held) continue;
        this.tally.count(climber.slot, 'nuss');
        climber.slideTo = Math.max(0, climber.distance - nuts.back);
        climber.stunUntil = now + nuts.stunS;
      }
    }
    this.falls = this.falls.filter((fall) => now < fall.at + nuts.lastS);
  }
}
