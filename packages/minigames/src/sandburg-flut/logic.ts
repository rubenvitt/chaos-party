/**
 * Logik der Sandburg-Flut (rein, MG-182): A halten füllt den Eimer, Loslassen kippt ihn auf die
 * eigene Mauer; ein randvoller Eimer bringt am meisten, ein überfüllter nichts. Alle paar Sekunden
 * kommt eine Welle, für jeden Abschnitt verschieden hoch. Ein Graben (B) lenkt die halbe Welle zur
 * höchsten anderen Mauer. Hält die Mauer, gibt es Punkte und der Turm dahinter bleibt stehen.
 */
import { CoopRules, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const SAND_RULES = {
  /** Eimer voll nach so vielen Sekunden; kurz darüber läuft er über. */
  fillS: 0.75,
  spillAt: 1.5,
  /** Ab hier zählt er als voll, darunter bleibt nur ein Teil. */
  full: 0.75,
  sand: { full: 13, part: 10 },
  maxWall: 120,
  /** Zeit bis zur ersten Welle und zwischen den Wellen, Anfang und Ende. */
  firstS: 5,
  every: [6, 4.8],
  /** Wellen kommen so lange vorher in Sicht. */
  rollS: 3.2,
  /** Höhe der ersten und letzten Welle, dazu die Streuung je Abschnitt. */
  height: [38, 104],
  vary: 0.4,
  /** Anteil der Welle, den der Graben weiterschickt. */
  ditch: 0.5,
  /** So viel davon kommt bei der anderen Mauer an, der Rest versickert. */
  arrives: 0.3,
  digS: 1.2,
  /** So viel Mauer nimmt eine gehaltene Welle mit. */
  wear: 0.8,
  held: 3,
  /** Je so viel Mauer über der Welle ein Punkt mehr, aber nicht hinter einem Graben. */
  spare: 8,
} as const;

export interface Section {
  readonly slot: Slot;
  wall: number;
  /** Seit wann der Eimer gefüllt wird, sonst `null`. */
  fillFrom: number | null;
  ditch: boolean;
  busyUntil: number;
  /** Höhe der nächsten Welle vor diesem Abschnitt (ohne Gräben). */
  wave: number;
  towers: number;
  lostAt: number;
}

export type SandEvent =
  | {
      readonly type: 'dump' | 'spill' | 'ditch' | 'held' | 'flood';
      readonly at: Section;
      readonly points: number;
    }
  | { readonly type: 'roll' };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'voll', min: 6, text: (name, n) => `${name} kippt ${n} randvolle Eimer.` },
  { kind: 'top', stat: 'graben', min: 2, text: (name, n) => `${name} leitet ${n} Wellen um.` },
  { kind: 'top', stat: 'nass', min: 2, text: (name, n) => `${name} bekommt ${n}× nasse Füße.` },
];

export class SandLogic extends CoopRules<'voll' | 'graben' | 'nass'> {
  protected readonly highlightRules = HIGHLIGHTS;
  protected override readonly sharedName = 'Türme';
  protected readonly goals = [
    [6, 11, 14],
    [9, 16, 21],
    [12, 21, 28],
  ] as const;
  readonly sections: readonly Section[];
  /** Nächste Welle: wann sie auf die Mauer trifft. */
  hitAt: number = SAND_RULES.firstS;
  waves = 0;
  private saved = 0;
  private rolling = false;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.sections = slots.map((slot) => ({
      ...{ slot, wall: 0, fillFrom: null, ditch: false, busyUntil: 0 },
      ...{ wave: 0, towers: 0, lostAt: -9 },
    }));
    this.draw();
  }

  /** Gerettete Türme aller Abschnitte. */
  get shared(): number {
    return this.saved;
  }

  section(slot: Slot): Section | undefined {
    return this.sections.find((at) => at.slot === slot);
  }

  /** Füllstand des Eimers, 1 = voll. */
  load(at: Section): number {
    return at.fillFrom === null ? 0 : (this.clock.time - at.fillFrom) / SAND_RULES.fillS;
  }

  /** Wie weit die Welle ist: 0 am Horizont, 1 an der Mauer; `null` ohne Welle in Sicht. */
  get roll(): number | null {
    const left = this.hitAt - this.clock.time;
    return left > SAND_RULES.rollS ? null : 1 - Math.max(0, left) / SAND_RULES.rollS;
  }

  /** Höhe, die einen Abschnitt wirklich trifft, mit allen Gräben. */
  impact(at: Section): number {
    const { arrives, ditch } = SAND_RULES;
    let sum = at.ditch ? at.wave * (1 - ditch) : at.wave;
    for (const other of this.sections)
      if (other.ditch && this.neighbour(other) === at) sum += other.wave * arrives;
    return sum;
  }

  /** Wohin der Graben führt: zur höchsten Mauer der anderen. */
  neighbour(from: Section): Section | null {
    let best: Section | null = null;
    for (const at of this.sections) if (at !== from && (!best || at.wall > best.wall)) best = at;
    return best;
  }

  hold(slot: Slot): null {
    const at = this.section(slot);
    const now = this.clock.time;
    if (at?.fillFrom === null && now >= at.busyUntil) at.fillFrom = now;
    return null;
  }

  release(slot: Slot): SandEvent | null {
    const R = SAND_RULES;
    const at = this.section(slot);
    if (at?.fillFrom == null) return null;
    const load = this.load(at);
    at.fillFrom = null;
    if (load < 0.2) return null;
    const full = load >= R.full;
    const sand = full ? R.sand.full : R.sand.part * load;
    at.wall = Math.min(R.maxWall, at.wall + sand);
    if (full) this.tally.count(slot, 'voll');
    return { type: 'dump', at, points: 0 };
  }

  dig(slot: Slot): SandEvent | null {
    const at = this.section(slot);
    const now = this.clock.time;
    if (!at || at.ditch || now < at.busyUntil || !this.neighbour(at)) return null;
    Object.assign(at, { ditch: true, fillFrom: null, busyUntil: now + SAND_RULES.digS });
    this.tally.count(slot, 'graben');
    return { type: 'ditch', at, points: 0 };
  }

  step(dt: number): SandEvent[] {
    if (this.finished) return [];
    const R = SAND_RULES;
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: SandEvent[] = [];
    for (const at of this.sections) {
      if (at.fillFrom === null || this.load(at) < R.spillAt) continue;
      Object.assign(at, { fillFrom: null, busyUntil: now + 0.35 });
      events.push({ type: 'spill', at, points: 0 });
    }
    if (!this.rolling && this.roll !== null) {
      this.rolling = true;
      events.push({ type: 'roll' });
    }
    if (now >= this.hitAt) events.push(...this.crash(now));
    return events;
  }

  private crash(now: number): SandEvent[] {
    const R = SAND_RULES;
    const hits = this.sections.map((at) => ({ at, power: this.impact(at) }));
    const events = hits.map(({ at, power }): SandEvent => {
      if (at.wall < power) {
        Object.assign(at, { wall: at.wall * 0.25, lostAt: now });
        this.tally.count(at.slot, 'nass');
        return { type: 'flood', at, points: 0 };
      }
      const points = R.held + (at.ditch ? 0 : Math.floor((at.wall - power) / R.spare));
      this.board.add(at.slot, points);
      at.wall = Math.max(0, at.wall - power * R.wear);
      at.towers++;
      this.saved++;
      return { type: 'held', at, points };
    });
    for (const at of this.sections) at.ditch = false;
    this.waves++;
    this.rolling = false;
    const [slow, fast] = R.every;
    this.hitAt = now + slow + (fast - slow) * this.clock.progress;
    this.draw();
    return events;
  }

  private draw(): void {
    const [low, high] = SAND_RULES.height;
    const base = low + (high - low) * Math.min(1, this.hitAt / this.clock.limitS);
    for (const at of this.sections)
      at.wave = Math.round(base * (1 + (this.rng.next() * 2 - 1) * SAND_RULES.vary));
  }
}
