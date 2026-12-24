/**
 * Logik von Glockenspiel-Kette (rein, MG-038): Eine Reihe Glocken, reihum verteilt. Der Funke
 * springt meist zur Nachbarglocke, manchmal weiter oder zurück. Jede Person ist in jedem Block
 * gleich oft dran. Jeder Treffer verlängert die gemeinsame Kette, jeder Patzer zerreißt sie.
 */
import {
  LagTrim,
  MatchRules,
  gradeOf,
  missedAfter,
  type Grade,
  type HighlightRule,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const GLOCKEN_RULES = {
  /** So viele Glocken gehören jeder Person. */
  bellsEach: 2,
  /** Sekunden von Glocke zu Glocke am Anfang und am Ende. */
  slowS: 0.62,
  fastS: 0.4,
  firstS: 1.8,
  points: { perfect: 3, good: 2 } satisfies Record<Grade, number>,
  /** Alle so viele Kettenglieder gibt es einen Punkt mehr je Treffer, höchstens `max`. */
  chain: { every: 4, max: 3 },
  /** Falsch geläutet: Abzug und kurze Sperre. */
  wrong: { cost: 1, lockS: 0.4 },
  /** Gewicht der nächsten Glocke nach Abstand: nah ist wahrscheinlicher. */
  near: 2.2,
} as const;

/** Ein Halt des Funkens. */
export interface Stop {
  readonly id: number;
  readonly bell: number;
  readonly owner: Slot;
  readonly at: number;
  state: 'open' | Grade | 'missed';
}

export type GlockenEvent =
  | { readonly type: 'land'; readonly stop: Stop }
  | { readonly type: 'ring'; readonly stop: Stop; readonly grade: Grade; readonly points: number }
  | { readonly type: 'break'; readonly slot: Slot; readonly length: number }
  | { readonly type: 'wrong'; readonly slot: Slot };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'perfect', min: 8, text: (name, n) => `${name} läutet ${n}× glockenrein.` },
  { kind: 'top', stat: 'broke', min: 3, text: (name, n) => `${name} reißt ${n}× die Kette ab.` },
];

export class GlockenLogic extends MatchRules<'perfect' | 'broke'> {
  protected readonly highlightRules = HIGHLIGHTS;
  /** Wem welche Glocke gehört. */
  readonly bells: readonly Slot[];
  readonly lag = new LagTrim();
  /** Letzter, laufender und nächste Halte, ältester zuerst. */
  stops: Stop[] = [];
  chain = 0;
  longest = 0;
  private readonly lockedUntil = new Map<Slot, number>();
  private landed = -1;
  private serial = 0;
  private bell = 0;
  private nextAt: number = GLOCKEN_RULES.firstS;
  /** Wer in diesem Block noch drankommt. */
  private due: Slot[] = [];
  private closing = false;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.bells = Array.from({ length: GLOCKEN_RULES.bellsEach }, () => slots).flat();
    this.extend();
  }

  /** Halt, auf dem der Funke zuletzt gelandet ist (`null` = noch keiner). */
  get lit(): Stop | null {
    return this.stops.find((stop) => stop.id === this.landed) ?? null;
  }

  /** Nächster Halt, zu dem der Funke gerade springt. */
  get next(): Stop | null {
    return this.stops.find((stop) => stop.id > this.landed) ?? null;
  }

  locked(slot: Slot): boolean {
    return this.clock.time < (this.lockedUntil.get(slot) ?? 0);
  }

  ring(slot: Slot): GlockenEvent[] {
    const now = this.clock.time;
    if (this.finished || !this.slots.includes(slot) || this.locked(slot)) return [];
    const off = (stop: Stop) => Math.abs(this.lag.offset(slot, now, stop.at));
    const stop = this.stops
      .filter((entry) => entry.owner === slot && entry.state === 'open')
      .sort((a, b) => off(a) - off(b))[0];
    const grade = stop ? gradeOf(off(stop)) : null;
    if (stop) this.lag.learn(slot, now, stop.at);
    if (!stop || !grade) {
      // Vor der ersten Glocke darf man den Knopf ausprobieren.
      if (this.landed < 0) return [];
      const { cost, lockS } = GLOCKEN_RULES.wrong;
      this.lockedUntil.set(slot, now + lockS);
      this.board.add(slot, -cost);
      return [{ type: 'wrong', slot }, ...this.tear(slot)];
    }
    stop.state = grade;
    const { every, max } = GLOCKEN_RULES.chain;
    const points = GLOCKEN_RULES.points[grade] + Math.min(max, Math.floor(this.chain / every));
    this.chain++;
    this.longest = Math.max(this.longest, this.chain);
    this.board.add(slot, points);
    if (grade === 'perfect') this.tally.count(slot, 'perfect');
    return [{ type: 'ring', stop, grade, points }];
  }

  step(dt: number): GlockenEvent[] {
    if (this.finished) return [];
    const events: GlockenEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const next = this.next;
    if (next && now >= next.at) {
      this.landed = next.id;
      events.push({ type: 'land', stop: next });
    }
    for (const stop of this.stops) {
      if (stop.state !== 'open' || now <= missedAfter(stop.at)) continue;
      stop.state = 'missed';
      events.push(...this.tear(stop.owner));
    }
    this.stops = this.stops.filter((stop) => stop.id >= this.landed || stop.state === 'open');
    this.extend();
    return events;
  }

  override highlights(names: ReadonlyMap<Slot, string>): string[] {
    const team = this.longest >= 12 ? [`Eure längste Kette: ${String(this.longest)} Glocken.`] : [];
    return [...super.highlights(names), ...team].slice(0, 3);
  }

  private tear(slot: Slot): GlockenEvent[] {
    const length = this.chain;
    this.chain = 0;
    if (length === 0) return [];
    this.tally.count(slot, 'broke');
    return [{ type: 'break', slot, length }];
  }

  /** Immer drei Halte im Voraus. */
  private extend(): void {
    const { slowS, fastS, near } = GLOCKEN_RULES;
    while (!this.closing && this.stops.filter((stop) => stop.id > this.landed).length < 3) {
      const share = Math.min(1, this.nextAt / this.clock.limitS);
      const gap = slowS + (fastS - slowS) * share;
      if (this.due.length === 0) {
        this.due = [...this.slots, ...this.slots];
        // Nur ganze Blöcke, sonst käme am Ende jemand einmal weniger dran.
        this.closing = missedAfter(this.nextAt + gap * this.due.length) > this.clock.limitS;
        if (this.closing) return;
      }
      const choices = this.bells.flatMap((owner, bell) => {
        const far = Math.abs(bell - this.bell);
        if (!this.due.includes(owner) || (far === 0 && this.serial > 0)) return [];
        // Vorwärts ist etwas wahrscheinlicher als zurück.
        return [{ owner, bell, weight: (bell > this.bell ? 1.6 : 1) / Math.max(1, far) ** near }];
      });
      // Ist nur noch dran, wem die Glocke unter dem Funken gehört, springt er zur anderen.
      let roll = this.rng.next() * choices.reduce((sum, { weight }) => sum + weight, 0);
      const pick = choices.find(({ weight }) => (roll -= weight) <= 0) ?? choices[0];
      if (!pick) return;
      this.due.splice(this.due.indexOf(pick.owner), 1);
      this.bell = pick.bell;
      this.stops.push({
        id: this.serial++,
        bell: pick.bell,
        owner: pick.owner,
        at: this.nextAt,
        state: 'open',
      });
      this.nextAt += gap;
    }
  }
}
