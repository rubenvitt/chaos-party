/**
 * Logik von Domino-Linien (rein, MG-128): Wer A hält und läuft, stellt alle `gap` Meter einen Stein
 * auf. Nach dem Legen stößt jeder seinen ersten Stein an; ein Stein nimmt alle mit, die nah genug
 * vor ihm stehen. Er zählt für die Welle, die ihn zuerst umwirft, goldene mehr. Weiter laufen die
 * Wellen nur über eigene und goldene Steine: Wer kreuzt, stiehlt die Kreuzung, nicht die ganze
 * Reihe (verworfen, das war Zufall, EXP-064). Danach ist der Tisch leer, die nächste Runde beginnt.
 */
import {
  MatchRules,
  arenaLayout,
  createWalker,
  distance,
  randomInBounds,
  resolveBumps,
  setWalkerStick,
  stepWalker,
  type HighlightRule,
  type Point,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const DOMINO_RULES = {
  halfX: 9.5,
  halfZ: 4.6,
  speed: 4.4,
  dashFactor: 1,
  dashS: 0,
  dashCooldownS: 0,
  /** Abstand der Steine, Vorrat je Runde. */
  gap: 0.6,
  stones: 28,
  rounds: 4,
  layS: 7.6,
  toppleS: 3.4,
  /** So weit und so schräg stößt ein fallender Stein den nächsten an. */
  reach: 0.86,
  spread: 1.35,
  fallS: 0.065,
  /** Pause vor dem Anstoßen. */
  pushS: 0.5,
  golds: 13,
  goldPoints: 5,
} as const;

const BUMPS = { bodyRadius: 0.4, knockback: 0, stunS: 0 } as const;

export const DOMINO_ARENA = arenaLayout({
  form: 'eckig',
  halfX: DOMINO_RULES.halfX,
  halfZ: DOMINO_RULES.halfZ,
});

export interface Stone {
  readonly id: number;
  readonly x: number;
  readonly z: number;
  /** Wer ihn gelegt hat, `null` = goldener Stein auf dem Tisch. */
  readonly slot: Slot | null;
  /** Richtung der Reihe an dieser Stelle. */
  heading: number;
  /** Wer ihn umgeworfen hat und wann (`null` = steht). */
  by: Slot | null;
  fallenAt: number;
}

/** Eine Welle erreicht einen Stein. */
interface Pulse {
  readonly stone: Stone;
  readonly slot: Slot;
  readonly at: number;
}

export type Layer = WalkerState & {
  readonly slot: Slot;
  laying: boolean;
  left: number;
  first: Stone | null;
  last: Stone | null;
};

export type DominoEvent =
  | { type: 'stone'; stone: Stone }
  | { type: 'topple'; round: number }
  | { type: 'fall'; stone: Stone; by: Slot; stolen: boolean }
  | { type: 'round'; round: number };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'welle',
    min: 20,
    text: (name, n) => `Die Welle von ${name} wirft ${n} Steine um.`,
  },
  { kind: 'top', stat: 'geklaut', min: 4, text: (name, n) => `${name} kippt ${n} fremde Steine.` },
  { kind: 'top', stat: 'gold', min: 3, text: (name, n) => `${name} erwischt ${n} goldene Steine.` },
];

export class DominoLogic extends MatchRules<'welle' | 'geklaut' | 'gold'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly layers: Layer[];
  readonly stones: Stone[] = [];
  round = 0;
  phase: 'lay' | 'topple' = 'lay';
  private until: number = DOMINO_RULES.layS;
  private count = 0;
  private pulses: Pulse[] = [];
  /** Steine, die eine Welle schon erreicht hat. */
  private readonly wave = new Map<Slot, Set<Stone>>();

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.layers = slots.map((slot) => ({
      slot,
      laying: false,
      left: 0,
      first: null,
      last: null,
      ...createWalker(0, 0),
    }));
    this.setUp();
  }

  layer(slot: Slot): Layer | undefined {
    return this.layers.find((layer) => layer.slot === slot);
  }

  /** Restzeit der laufenden Phase. */
  get phaseLeft(): number {
    return Math.max(0, this.until - this.clock.time);
  }

  setStick(slot: Slot, x: number, y: number): void {
    const layer = this.layer(slot);
    if (layer) setWalkerStick(layer, x, y);
  }

  /** A gehalten = Steine legen. */
  hold(slot: Slot, on: boolean): void {
    const layer = this.layer(slot);
    if (layer) layer.laying = on;
  }

  step(dt: number): DominoEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: DominoEvent[] = [];
    for (const layer of this.layers) {
      stepWalker(layer, dt, now, DOMINO_RULES, DOMINO_ARENA.bounds);
    }
    resolveBumps(this.layers, now, BUMPS, DOMINO_ARENA.bounds);
    if (this.phase === 'lay') {
      for (const layer of this.layers) this.lay(layer, events);
      if (now >= this.until) this.push(now, events);
    } else {
      this.topple(now, events);
      if (now >= this.until && this.round + 1 < DOMINO_RULES.rounds) {
        this.round++;
        this.phase = 'lay';
        this.until = now + DOMINO_RULES.layS;
        this.setUp();
        events.push({ type: 'round', round: this.round });
      }
    }
    return events;
  }

  private lay(layer: Layer, events: DominoEvent[]): void {
    const { gap } = DOMINO_RULES;
    if (!layer.laying || layer.left <= 0) return;
    if (layer.last && distance(layer.last, layer) < gap) return;
    const { slot, heading } = layer;
    const stone = this.put(layer, slot, heading);
    // Die Reihe zeigt vom vorigen Stein zu diesem, auch wenn unterwegs Schlenker waren.
    if (layer.last && distance(layer.last, stone) <= DOMINO_RULES.reach) {
      layer.last.heading = Math.atan2(stone.x - layer.last.x, stone.z - layer.last.z);
    }
    layer.first ??= stone;
    layer.last = stone;
    layer.left--;
    events.push({ type: 'stone', stone });
  }

  private put({ x, z }: Point, slot: Slot | null, heading: number): Stone {
    const id = ++this.count;
    const stone: Stone = { id, x, z, slot, heading, by: null, fallenAt: 0 };
    this.stones.push(stone);
    return stone;
  }

  private push(now: number, events: DominoEvent[]): void {
    this.phase = 'topple';
    this.until = now + DOMINO_RULES.toppleS;
    this.pulses = [];
    for (const { first, slot } of this.layers) {
      this.wave.set(slot, new Set(first ? [first] : []));
      if (first) this.pulses.push({ stone: first, slot, at: now + DOMINO_RULES.pushS });
    }
    events.push({ type: 'topple', round: this.round });
  }

  private topple(now: number, events: DominoEvent[]): void {
    const due = this.pulses.filter((pulse) => now >= pulse.at);
    if (due.length === 0) return;
    this.pulses = this.pulses.filter((pulse) => now < pulse.at);
    for (const { stone, slot, at } of due) {
      if (stone.by === null) this.fall(stone, slot, now, events);
      if (stone.slot !== null && stone.slot !== slot) continue;
      const { reach, spread, fallS } = DOMINO_RULES;
      const wave = this.wave.get(slot);
      for (const next of this.stones) {
        if (!wave || wave.has(next) || distance(stone, next) > reach) continue;
        const toward = Math.atan2(next.x - stone.x, next.z - stone.z);
        if (Math.abs(angleGap(toward, stone.heading)) > spread) continue;
        wave.add(next);
        // Er kippt in Stoßrichtung: entlang seiner Reihe oder ihr entgegen, Gold einfach weiter.
        if (next.slot === null) next.heading = stone.heading;
        else if (Math.abs(angleGap(next.heading, toward)) > Math.PI / 2) next.heading += Math.PI;
        this.pulses.push({ stone: next, slot, at: at + fallS });
      }
    }
  }

  private fall(stone: Stone, by: Slot, now: number, events: DominoEvent[]): void {
    stone.by = by;
    stone.fallenAt = now;
    const stolen = stone.slot !== null && stone.slot !== by;
    this.board.add(by, stone.slot === null ? DOMINO_RULES.goldPoints : 1);
    const wave = this.stones.filter((other) => other.by === by).length;
    this.tally.peak(by, 'welle', wave);
    if (stolen) this.tally.count(by, 'geklaut');
    if (stone.slot === null) this.tally.count(by, 'gold');
    events.push({ type: 'fall', stone, by, stolen });
  }

  /** Tisch räumen, Gold verteilen, Figuren an die Seiten. */
  private setUp(): void {
    const { golds, stones, halfX, halfZ } = DOMINO_RULES;
    this.stones.length = 0;
    this.pulses = [];
    const bounds = { kind: 'rect', halfX: halfX - 1, halfZ: halfZ - 0.8 } as const;
    const next = () => this.rng.next();
    for (let tries = 0; this.stones.length < golds && tries < 400; tries++) {
      const at = randomInBounds(next, bounds);
      if (this.stones.every((other) => distance(other, at) > 1.7)) this.put(at, null, 0);
    }
    for (const [index, layer] of this.layers.entries()) {
      const seat = (index + this.round) % 4;
      const sx = seat % 2 === 0 ? -1 : 1;
      const sz = seat < 2 ? 1 : -1;
      layer.x = sx * (halfX - 1.2);
      layer.z = sz * (halfZ - 1.4);
      layer.heading = -sx * (Math.PI / 2);
      Object.assign(layer, { left: stones, first: null, last: null });
    }
  }
}

/** Winkel zwischen zwei Richtungen, −π…π. */
export function angleGap(a: number, b: number): number {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}
