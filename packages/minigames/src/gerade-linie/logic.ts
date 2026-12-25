/**
 * Logik von Gerade Linie (rein, MG-148): Jeder zieht auf dem eigenen Blech eine Spur aus Zuckerguss
 * nach, alle bekommen dieselben Bleche. Jeder Tupfer auf der Spur zählt; wer daneben kleckert, klebt
 * kurz fest und macht am letzten Tupfer weiter. Ein fertiges Blech kommt sofort in den Ofen.
 */
import {
  createAim,
  MatchRules,
  setAimStick,
  stepAim,
  type AimState,
  type HighlightRule,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const LINIE_RULES = {
  /** Tupfer je Blech und halbe Größe der Fläche (m). */
  dots: 16,
  half: 1.75,
  speed: 3.4,
  /** Halbe Breite der Spur auf dem ersten und ab dem letzten Blech der Liste. */
  width: [0.44, 0.27],
  /** Zittern der Spur (m) auf dem ersten und ab dem letzten Blech der Liste. */
  shake: [0.02, 0.12],
  /** Ab diesem Blech wird es nicht mehr schwerer. */
  hardest: 6,
  /** So stark zieht die Spur den Spritzbeutel zu sich (je s). */
  pull: 3.5,
  leadS: 0.8,
  bakeS: 0.7,
  blotS: 0.55,
  dot: 1,
  /** Extra für ein Blech, und für eines ganz ohne Klecks. */
  sheet: 4,
  clean: 10,
  finaleS: 12,
} as const;
const R = LINIE_RULES;

/** Kurvenformen als Daten: Punkte in Blech-Einheiten (−1 … 1), dazwischen wird geglättet. */
export const TRAILS: readonly (readonly (readonly [number, number])[])[] = [
  [
    [-0.95, -0.5],
    [-0.3, 0.1],
    [0.3, -0.1],
    [0.95, 0.5],
  ],
  [
    [-0.9, 0.8],
    [0.7, 0.75],
    [-0.7, -0.7],
    [0.9, -0.8],
  ],
  [
    [-0.9, -0.8],
    [-0.6, 0.8],
    [0, -0.7],
    [0.6, 0.8],
    [0.9, -0.8],
  ],
  [
    [0.1, 0.05],
    [0.5, 0.4],
    [-0.1, 0.9],
    [-0.9, 0.1],
    [-0.2, -0.9],
    [0.95, -0.4],
  ],
  [
    [-0.95, 0.1],
    [-0.55, 0.8],
    [0, 0.15],
    [0.55, 0.8],
    [0.9, 0.1],
    [0, -0.9],
  ],
  [
    [-0.9, -0.2],
    [-0.3, 0.9],
    [0.1, -0.2],
    [-0.4, -0.85],
    [0.6, -0.8],
    [0.9, 0.7],
  ],
];

export interface Pen extends AimState {
  /** Laufendes Blech ab 0 und gezogene Tupfer darauf. */
  sheet: number;
  done: number;
  blots: number;
  /** Klebt fest bis, nächstes Blech ab. */
  stuckUntil: number;
  readyAt: number;
  /** Letzte Kleckse auf diesem Blech, für die Ansicht. */
  spills: { readonly x: number; readonly y: number }[];
}

export type LinieEvent =
  | { readonly type: 'dot' | 'blot' | 'sheet'; readonly pen: Pen }
  | { readonly type: 'fresh'; readonly pen: Pen };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'klecks', min: 3, text: (name, n) => `${name} kleckert ${n}× daneben.` },
  {
    kind: 'top',
    stat: 'sauber',
    min: 2,
    text: (name, n) => `${name} verziert ${n} Bleche makellos.`,
  },
  { kind: 'top', stat: 'bleche', min: 3, text: (name, n) => `${name} schafft ${n} Bleche.` },
];

export interface TrailDot {
  readonly x: number;
  readonly y: number;
}

/** Gleichmäßig verteilte Tupfer auf der geglätteten Kurve (Catmull-Rom), ohne Zittern. */
export function layTrail(form: number, flip: number): TrailDot[] {
  const points = TRAILS[form % TRAILS.length] ?? [];
  const at = (n: number) => points[Math.max(0, Math.min(points.length - 1, n))] ?? [0, 0];
  const fine: TrailDot[] = [];
  for (let n = 0; n < points.length - 1; n++) {
    const [a, b, c, d] = [at(n - 1), at(n), at(n + 1), at(n + 2)];
    for (let k = 0; k < 24; k++) {
      const t = k / 24;
      const mix = (axis: 0 | 1) =>
        0.5 *
        (2 * b[axis] +
          (c[axis] - a[axis]) * t +
          (2 * a[axis] - 5 * b[axis] + 4 * c[axis] - d[axis]) * t * t +
          (3 * b[axis] - a[axis] - 3 * c[axis] + d[axis]) * t * t * t);
      fine.push({ x: mix(0) * flip, y: mix(1) });
    }
  }
  const [endX, endY] = at(points.length - 1);
  fine.push({ x: endX * flip, y: endY });
  const lengths = [0];
  for (let n = 1; n < fine.length; n++) {
    const [from, to] = [fine[n - 1], fine[n]];
    const step = from && to ? Math.hypot(to.x - from.x, to.y - from.y) : 0;
    lengths.push((lengths[n - 1] ?? 0) + step);
  }
  const whole = lengths.at(-1) ?? 1;
  return Array.from({ length: R.dots }, (_, n) => {
    const goal = (n / (R.dots - 1)) * whole;
    const { x, y } = fine[
      Math.max(
        0,
        lengths.findIndex((length) => length >= goal - 1e-9),
      )
    ] ?? {
      x: 0,
      y: 0,
    };
    return { x: x * R.half, y: y * R.half };
  });
}

export class LinieLogic extends MatchRules<'klecks' | 'sauber' | 'bleche'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly pens: Pen[];
  /** Tupfer je Blech, für alle gleich; entstehen, sobald der Erste dort ankommt. */
  private readonly trails: TrailDot[][] = [];
  private last = -1;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, R.finaleS);
    this.pens = slots.map((slot) => ({
      ...createAim(slot, 0, 0),
      sheet: 0,
      done: 0,
      blots: 0,
      stuckUntil: 0,
      readyAt: R.leadS,
      spills: [],
    }));
    for (const pen of this.pens) this.home(pen);
  }

  get factor(): number {
    return this.clock.finale ? 2 : 1;
  }

  pen(slot: Slot): Pen | undefined {
    return this.pens.find((pen) => pen.slot === slot);
  }

  setStick(slot: Slot, x: number, y: number): void {
    const pen = this.pen(slot);
    if (pen) setAimStick(pen, x, y);
  }

  trail(sheet: number): readonly TrailDot[] {
    while (this.trails.length <= sheet) {
      const forms = TRAILS.map((_, n) => n).filter((n) => n !== this.last);
      this.last = this.trails.length === 0 ? 0 : this.rng.pick(forms);
      this.trails.push(layTrail(this.last, this.rng.next() < 0.5 ? -1 : 1));
    }
    return this.trails[sheet] ?? [];
  }

  private level(sheet: number): number {
    return Math.min(1, sheet / R.hardest);
  }

  widthOf(sheet: number): number {
    return R.width[0] + (R.width[1] - R.width[0]) * this.level(sheet);
  }

  /** Wo ein Tupfer der Spur gerade ist, mit Zittern. */
  dotAt(sheet: number, n: number): TrailDot {
    const { x, y } = this.trail(sheet)[n] ?? { x: 0, y: 0 };
    const shake = R.shake[0] + (R.shake[1] - R.shake[0]) * this.level(sheet);
    const t = this.clock.time * 2.6;
    return { x: x + Math.sin(t + n * 0.7) * shake, y: y + Math.cos(t * 0.8 + n * 0.9) * shake };
  }

  busy(pen: Pen): boolean {
    return this.clock.time < Math.max(pen.stuckUntil, pen.readyAt);
  }

  step(dt: number): LinieEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: LinieEvent[] = [];
    for (const pen of this.pens) {
      if (pen.done === R.dots && now >= pen.readyAt) {
        pen.sheet++;
        this.home(pen);
        events.push({ type: 'fresh', pen });
      }
      if (this.busy(pen)) {
        // Klebt fest und zittert mit seinem Tupfer mit.
        if (pen.done > 0 && pen.done < R.dots) this.put(pen);
        continue;
      }
      const box = {
        minX: -R.half - 0.3,
        maxX: R.half + 0.3,
        minY: -R.half - 0.3,
        maxY: R.half + 0.3,
      };
      stepAim(pen, dt, R.speed, box);
      this.draw(pen, dt, now, events);
    }
    return events;
  }

  private draw(pen: Pen, dt: number, now: number, events: LinieEvent[]): void {
    const width = this.widthOf(pen.sheet);
    const next = this.dotAt(pen.sheet, pen.done);
    if (Math.hypot(pen.x - next.x, pen.y - next.y) <= width) {
      pen.done++;
      this.board.add(pen.slot, R.dot * this.factor);
      events.push({ type: 'dot', pen });
      if (pen.done === R.dots) this.bake(pen, now, events);
      return;
    }
    const last = this.dotAt(pen.sheet, Math.max(0, pen.done - 1));
    const [dx, dy] = [next.x - last.x, next.y - last.y];
    const along = ((pen.x - last.x) * dx + (pen.y - last.y) * dy) / (dx * dx + dy * dy || 1);
    const share = Math.max(0, Math.min(1, along));
    const [offX, offY] = [last.x + dx * share - pen.x, last.y + dy * share - pen.y];
    if (Math.hypot(offX, offY) <= width + 0.06) {
      pen.x += offX * Math.min(1, R.pull * dt);
      pen.y += offY * Math.min(1, R.pull * dt);
      return;
    }
    pen.spills.push({ x: pen.x, y: pen.y });
    if (pen.spills.length > 3) pen.spills.shift();
    pen.blots++;
    pen.stuckUntil = now + R.blotS;
    this.tally.count(pen.slot, 'klecks');
    this.put(pen);
    events.push({ type: 'blot', pen });
  }

  private bake(pen: Pen, now: number, events: LinieEvent[]): void {
    pen.readyAt = now + R.bakeS;
    this.board.add(pen.slot, (R.sheet + (pen.blots === 0 ? R.clean : 0)) * this.factor);
    this.tally.count(pen.slot, 'bleche');
    if (pen.blots === 0) this.tally.count(pen.slot, 'sauber');
    events.push({ type: 'sheet', pen });
  }

  /** Zurück zum letzten gezogenen Tupfer. */
  private put(pen: Pen): void {
    Object.assign(pen, this.dotAt(pen.sheet, Math.max(0, pen.done - 1)));
  }

  private home(pen: Pen): void {
    Object.assign(pen, { done: 0, blots: 0, spills: [] });
    this.put(pen);
  }
}
