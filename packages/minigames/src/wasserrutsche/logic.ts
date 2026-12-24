/**
 * Logik von Wasserrutsche (rein, MG-087): Jeder rutscht in seiner Rinne, alle Rinnen haben dieselben
 * Kurven. Eine Kurve drückt nach außen, umso mehr, je schneller man ist; mit dem Stick lehnt man
 * sich dagegen. Zu weit oben am Rand fliegt man hinaus. In der Röhre kann nichts passieren.
 */
import { gapToLead, RaceRules, type HighlightRule, type Racer } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const RUTSCH_RULES = {
  course: 540,
  /** Zieltempo mit Stick runter, in der Mitte und hoch. */
  speed: { brake: 6.5, sit: 9.5, lie: 15 },
  speedUp: 1.1,
  slowDown: 2.4,
  /** Kurvendruck bei Tempo `sit` und Stärke 1, Gegenlehnen und wie flott man rutscht (1/s). */
  push: 0.78,
  lean: 0.62,
  settle: 3.6,
  out: { at: 1, airS: 1.9, speed: 4 },
  splash: { at: 0.62, reach: 0.3, boost: 5, fadeS: 1.4 },
  /** Aufholhilfe: Wasser schiebt hinten etwas mehr. */
  flow: { per: 0.004, max: 0.12 },
  /** Längen von Geraden, Kurven und Röhren. */
  straightM: [6, 14],
  curveM: [14, 24],
  tubeM: 22,
  strengths: [0.45, 0.75, 1.1],
} as const;

const R = RUTSCH_RULES;

export interface Section {
  readonly from: number;
  readonly to: number;
  readonly kind: 'gerade' | 'kurve' | 'roehre';
  /** Kurve: Stärke mit Vorzeichen (+ drückt nach rechts) und Stufe 1–3 für die Pfeile. */
  readonly bend: number;
  readonly level: number;
}

export interface Splash {
  readonly id: number;
  readonly at: number;
  /** Seite der Rinne, −1 links, 1 rechts. */
  readonly side: 1 | -1;
}

export interface Slider extends Racer {
  /** Sitzt noch oben, bis man sich mit dem Stick abstößt. */
  resting: boolean;
  speed: number;
  /** Lage in der Rinne: 0 unten, ±1 Rand. */
  phi: number;
  stick: { x: number; y: number };
  boost: number;
  outUntil: number;
  outSide: number;
}

export type RutschEvent =
  | { readonly type: 'out' | 'back' | 'tube' | 'finish'; readonly slot: Slot }
  | { readonly type: 'splash'; readonly slot: Slot; readonly splash: Splash };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'flug', min: 2, text: (n, c) => `${n} fliegt ${c}× aus der Rinne.` },
  { kind: 'top', stat: 'nass', min: 4, text: (n, c) => `${n} erwischt ${c}× Spritzwasser.` },
];

export class RutschLogic extends RaceRules<'flug' | 'nass'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly course = R.course;
  readonly sliders: Slider[];
  readonly sections: Section[] = [];
  readonly splashes: Splash[] = [];

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.build();
    this.sliders = slots.map((slot) => ({
      ...{ slot, distance: 0, resting: true, speed: 5, phi: 0, stick: { x: 0, y: 0 } },
      ...{ boost: 0, outUntil: 0, outSide: 0 },
    }));
  }

  slider(slot: Slot): Slider | undefined {
    return this.sliders.find((slider) => slider.slot === slot);
  }

  steer(slot: Slot, x: number, y: number): void {
    const slider = this.slider(slot);
    if (!slider) return;
    slider.stick = { x, y };
    if (Math.hypot(x, y) > 0.2) slider.resting = false;
  }

  sectionAt(at: number): Section | null {
    return this.sections.find(({ from, to }) => at >= from && at < to) ?? null;
  }

  isOut({ outUntil }: Slider): boolean {
    return outUntil > 0;
  }

  /** Wohin es einen in dieser Kurve bei diesem Tempo treibt (ohne Lehnen). */
  pushAt(bend: number, speed: number): number {
    return bend * R.push * (speed / R.speed.sit) ** 2;
  }

  step(dt: number): RutschEvent[] {
    if (this.finished) return [];
    const events: RutschEvent[] = [];
    this.clock.tick(dt);
    for (const slider of this.sliders) this.slide(slider, dt, events);
    const winner = this.settle(this.sliders);
    if (winner !== null) events.push({ type: 'finish', slot: winner });
    return events;
  }

  private slide(slider: Slider, dt: number, events: RutschEvent[]): void {
    const { slot, stick } = slider;
    if (slider.resting) return;
    if (this.isOut(slider)) {
      if (this.clock.time < slider.outUntil) return;
      Object.assign(slider, { outUntil: 0, phi: 0, speed: R.out.speed, boost: 0 });
      events.push({ type: 'back', slot });
    }
    const before = slider.distance;
    const section = this.sectionAt(before);
    const tube = section?.kind === 'roehre';
    const { brake, sit, lie } = R.speed;
    const want = stick.y > 0 ? sit + (lie - sit) * stick.y : sit + (sit - brake) * stick.y;
    const flow = 1 + Math.min(R.flow.max, gapToLead(slider, this.sliders) * R.flow.per);
    slider.boost = Math.max(0, slider.boost - (R.splash.boost / R.splash.fadeS) * dt);
    const target = want * flow + slider.boost;
    const rate = target > slider.speed ? R.speedUp : R.slowDown;
    slider.speed += (target - slider.speed) * Math.min(1, rate * dt);
    const push = tube ? 0 : this.pushAt(section?.bend ?? 0, slider.speed);
    slider.phi += (push + stick.x * R.lean - slider.phi) * Math.min(1, R.settle * dt);
    if (tube) slider.phi = Math.max(-0.9, Math.min(0.9, slider.phi));
    slider.distance += slider.speed * dt;
    if (tube !== (this.sectionAt(slider.distance)?.kind === 'roehre') && !tube) {
      events.push({ type: 'tube', slot });
    }
    for (const splash of this.splashes) {
      if (splash.at <= before || splash.at > slider.distance) continue;
      if (Math.abs(slider.phi - splash.side * R.splash.at) > R.splash.reach) continue;
      slider.boost = R.splash.boost;
      this.tally.count(slot, 'nass');
      events.push({ type: 'splash', slot, splash });
    }
    if (Math.abs(slider.phi) <= R.out.at) return;
    slider.outSide = Math.sign(slider.phi);
    slider.outUntil = this.clock.time + R.out.airS;
    this.tally.count(slot, 'flug');
    events.push({ type: 'out', slot });
  }

  /** Strecke bauen: Gerade, Kurve, Gerade …; ab und zu eine Röhre, Spritzwasser am Kurvenrand. */
  private build(): void {
    const { rng } = this;
    const between = ([low, high]: readonly [number, number]) => low + rng.next() * (high - low);
    let at = 0;
    const add = (length: number, kind: Section['kind'], bend = 0, level = 0) => {
      this.sections.push({ from: at, to: at + length, kind, bend, level });
      at += length;
    };
    add(16, 'gerade');
    for (let turn = 0; at < R.course; turn++) {
      const level = rng.int(1, 3);
      const side = rng.next() < 0.5 ? -1 : 1;
      const from = at;
      add(between(R.curveM), 'kurve', side * (R.strengths[level - 1] ?? 0.5), level);
      if (level < 3) {
        const id = this.splashes.length;
        this.splashes.push({ id, at: from + (at - from) * 0.6, side });
      }
      if (turn % 4 === 2) add(R.tubeM, 'roehre');
      add(between(R.straightM), 'gerade');
    }
  }
}
