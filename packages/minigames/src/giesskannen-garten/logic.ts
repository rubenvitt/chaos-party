/**
 * Logik von Gießkannen-Garten (rein, MG-063): Alle Blumen stehen gemischt in einem Beet. Der Stick
 * schiebt die Stelle, auf die der Wasserbogen fällt, A gießt, bis die Kanne leer ist. Eigene Blumen
 * wachsen in drei Stufen, auf fremden wächst Unkraut, das erst wieder weggespült werden muss.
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

export const GARTEN_RULES = {
  box: { minX: -5.6, maxX: 5.6, minY: -3.6, maxY: 3.6 },
  /** Pflanzlöcher: Spalten und Reihen mit Abstand. */
  cols: 5,
  rows: 4,
  gapX: 2.35,
  gapZ: 2,
  flowersEach: 3,
  aimSpeed: 6.5,
  /** Der Strahl hinkt dem Zielpunkt etwas hinterher (Zeitkonstante, s). */
  trailS: 0.14,
  splash: 0.95,
  /** Blumen: klein, mittel, groß. Große brauchen länger, bringen aber viel mehr. */
  kinds: [
    { growS: 1.5, bloom: 2 },
    { growS: 2.5, bloom: 5 },
    { growS: 3.4, bloom: 10 },
  ],
  stages: 3,
  stagePoints: 1,
  /** Unkraut: voll nach so viel fremdem Wasser, weg nach so viel eigenem. */
  weedS: 0.8,
  washS: 1.2,
  /** Kanne: reicht so lange, füllt sich so schnell; ganz leer muss sie erst bis `primed` voll sein. */
  tankS: 2.6,
  refillS: 2.1,
  primed: 0.35,
  finaleS: 8,
} as const;

export interface Gardener extends AimState {
  /** Wo das Wasser gerade landet. */
  dropX: number;
  dropY: number;
  holding: boolean;
  pouring: boolean;
  tank: number;
  /** Leer gelaufen: erst wieder ab `primed`. */
  dry: boolean;
}

export interface Flower {
  readonly id: number;
  readonly owner: Slot;
  spot: number;
  /** Index in `GARTEN_RULES.kinds`. */
  kind: number;
  /** Wachstum 0 … 1 und schon gezählte Stufen. */
  growth: number;
  stage: number;
  weed: number;
  /** Jemand gießt gerade. */
  wet: boolean;
}

export type GartenEvent =
  | { readonly type: 'dry'; readonly who: Gardener }
  | { readonly type: 'stage' | 'bloom' | 'choked'; readonly flower: Flower; readonly spot: number }
  | { readonly type: 'finale' };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'unkraut', min: 2, text: (name, n) => `${name} sät ${n}× Unkraut.` },
  { kind: 'top', stat: 'leer', min: 3, text: (name, n) => `${name} gießt ${n}× alles leer.` },
  { kind: 'top', stat: 'bluete', min: 3, text: (name, n) => `Bei ${name} blühen ${n} Blumen.` },
];

/** Mitte eines Pflanzlochs. */
export function spotAt(spot: number): { x: number; y: number } {
  const { cols, rows, gapX, gapZ } = GARTEN_RULES;
  const row = Math.floor(spot / cols);
  // Versetzte Reihen, damit man zwischen den Blumen hindurchzielen kann.
  const shift = row % 2 === 0 ? -0.3 : 0.3;
  return { x: ((spot % cols) - (cols - 1) / 2 + shift) * gapX, y: (row - (rows - 1) / 2) * gapZ };
}

export class GartenLogic extends MatchRules<'unkraut' | 'leer' | 'bluete'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly gardeners: Gardener[];
  readonly flowers: Flower[];

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, GARTEN_RULES.finaleS);
    const { cols, flowersEach, rows } = GARTEN_RULES;
    this.gardeners = slots.map((slot, index) => {
      const x = ((index + 0.5) / slots.length - 0.5) * 9;
      const aim = createAim(slot, x, 0);
      return { ...aim, dropX: x, dropY: 0, holding: false, pouring: false, tank: 1, dry: false };
    });
    const spots = Array.from({ length: cols * rows }, (_, spot) => spot);
    this.flowers = slots.flatMap((owner, index) =>
      Array.from({ length: flowersEach }, (_, n) => {
        const [spot = 0] = spots.splice(Math.floor(rng.next() * spots.length), 1);
        const id = index * flowersEach + n;
        return { id, owner, spot, kind: n, growth: 0, stage: 0, weed: 0, wet: false };
      }),
    );
  }

  gardener(slot: Slot): Gardener | undefined {
    return this.gardeners.find((who) => who.slot === slot);
  }

  setStick(slot: Slot, x: number, y: number): null {
    const who = this.gardener(slot);
    if (who) setAimStick(who, x, y);
    return null;
  }

  hold(slot: Slot, on: boolean): null {
    const who = this.gardener(slot);
    if (who) who.holding = on;
    return null;
  }

  /** Blumen, die Wasser an dieser Stelle abbekommen. */
  under(x: number, y: number): Flower[] {
    return this.flowers.filter(({ spot }) => {
      const at = spotAt(spot);
      return Math.hypot(at.x - x, at.y - y) <= GARTEN_RULES.splash;
    });
  }

  step(dt: number): GartenEvent[] {
    if (this.finished) return [];
    const R = GARTEN_RULES;
    const events: GartenEvent[] = [];
    if (this.clock.tick(dt).finaleStarted) events.push({ type: 'finale' });
    for (const flower of this.flowers) flower.wet = false;
    for (const who of this.gardeners) {
      stepAim(who, dt, R.aimSpeed, R.box);
      const follow = Math.min(1, dt / R.trailS);
      who.dropX += (who.x - who.dropX) * follow;
      who.dropY += (who.y - who.dropY) * follow;
      if (who.dry && who.tank >= R.primed) who.dry = false;
      who.pouring = who.holding && !who.dry;
      who.tank = Math.min(1, who.tank + (who.pouring ? -dt / R.tankS : dt / R.refillS));
      if (who.tank <= 0) {
        who.tank = 0;
        who.dry = true;
        this.tally.count(who.slot, 'leer');
        events.push({ type: 'dry', who });
      }
      if (!who.pouring) continue;
      for (const flower of this.under(who.dropX, who.dropY)) this.water(flower, who, dt, events);
    }
    return events;
  }

  private water(flower: Flower, who: Gardener, dt: number, events: GartenEvent[]): void {
    const R = GARTEN_RULES;
    const { spot } = flower;
    flower.wet = true;
    if (flower.owner !== who.slot) {
      const before = flower.weed;
      flower.weed = Math.min(1, before + dt / R.weedS);
      if (before < 0.5 && flower.weed >= 0.5) {
        this.tally.count(who.slot, 'unkraut');
        events.push({ type: 'choked', flower, spot });
      }
      return;
    }
    if (flower.weed > 0) {
      flower.weed = Math.max(0, flower.weed - dt / R.washS);
      return;
    }
    const { bloom = 0, growS = 1 } = R.kinds[flower.kind] ?? {};
    flower.growth = Math.min(1, flower.growth + dt / growS);
    const stage = Math.floor(flower.growth * R.stages + 1e-6);
    if (stage <= flower.stage) return;
    flower.stage = stage;
    this.board.add(who.slot, R.stagePoints);
    if (stage < R.stages) {
      events.push({ type: 'stage', flower, spot });
      return;
    }
    this.board.add(who.slot, bloom);
    this.tally.count(who.slot, 'bluete');
    events.push({ type: 'bloom', flower, spot });
    // Die Blüte wird gepflückt, anderswo keimt die nächste.
    const free = Array.from({ length: R.cols * R.rows }, (_, n) => n).filter(
      (n) => !this.flowers.some((other) => other.spot === n),
    );
    if (free.length > 0) flower.spot = this.rng.pick(free);
    flower.kind = this.rng.pick([0, 1, 2]);
    flower.growth = 0;
    flower.stage = 0;
  }
}
