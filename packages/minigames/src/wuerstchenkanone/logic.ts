/**
 * Logik der Würstchenkanone (rein, MG-070): je Platz eine Bahn mit einem Kistenturm. Der Stick
 * neigt das Rohr, A schießt. Ein Treffer haut eine Kiste heraus; je mehr noch darüber steht, desto
 * mehr wackelt der Turm, bis er kippt. Liegende Würstchen türmen sich auf und versperren flache
 * Bahnen, zu weite Schüsse landen beim Nachbarn.
 */
import { MatchRules, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const KANONE_RULES = {
  goal: 20,
  minDeg: 0,
  maxDeg: 65,
  turnDeg: 34,
  speed: 10,
  gravity: 10,
  muzzleY: 0.7,
  restS: 0.95,
  /** Türme: Kisten, Kistenhöhe, halbe Breite, Entfernung. */
  crates: 5,
  crateH: 0.8,
  crateHalf: 0.45,
  distance: [5, 9.2],
  /** Wackeln je Kiste, die über dem Treffer stand; ab 1 kippt der Turm. */
  wobble: 0.13,
  rebuildS: 1.1,
  /** Haufen: Feldgröße, Höhe je Würstchen, höchster Haufen. */
  cell: 0.8,
  pileH: 0.4,
  maxPile: 0.78,
  cells: 18,
} as const;

export interface Shot {
  readonly id: number;
  readonly slot: Slot;
  d: number;
  h: number;
  vd: number;
  vh: number;
}

export interface Lane {
  readonly slot: Slot;
  deg: number;
  stickY: number;
  readyAt: number;
  /** Turm: Entfernung, Kisten von unten nach oben (Farbe), Wackeln 0 … 1. */
  towerD: number;
  crates: number;
  wobble: number;
  /** Neuer Turm kommt um (0 = steht). */
  buildAt: number;
  /** Höhe der Würstchenhaufen je Feld. */
  piles: number[];
}

export type KanoneEvent =
  | { readonly type: 'fire'; readonly slot: Slot }
  | {
      readonly type: 'hit' | 'topple' | 'pile' | 'neighbour';
      readonly slot: Slot;
      readonly lane: Lane;
      readonly d: number;
      readonly h: number;
      readonly points: number;
    }
  | { readonly type: 'tower'; readonly lane: Lane };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'kipp', min: 2, text: (name, n) => `${name} kippt ${n} Türme um.` },
  {
    kind: 'top',
    stat: 'nachbar',
    min: 2,
    text: (name, n) => `${name} beliefert den Nachbarn ${n}×.`,
  },
  { kind: 'top', stat: 'haufen', min: 5, text: (name, n) => `${name} häuft ${n} Würstchen auf.` },
];

/** Startgeschwindigkeit eines Würstchens. */
export function launchShot(deg: number): { d: number; h: number; vd: number; vh: number } {
  const angle = (deg * Math.PI) / 180;
  const { muzzleY, speed } = KANONE_RULES;
  return { d: 0, h: muzzleY, vd: Math.cos(angle) * speed, vh: Math.sin(angle) * speed };
}

/** Wo endet ein Flugschritt? `null` = fliegt weiter. */
export function flyShot(
  shot: Omit<Shot, 'id' | 'slot'>,
  lane: Lane,
  dt: number,
): { type: 'crate'; index: number } | { type: 'ground' } | null {
  const { cell, crateH, crateHalf, gravity } = KANONE_RULES;
  shot.vh -= gravity * dt;
  shot.d += shot.vd * dt;
  shot.h += shot.vh * dt;
  if (lane.buildAt === 0 && Math.abs(shot.d - lane.towerD) < crateHalf) {
    const index = Math.floor(shot.h / crateH);
    if (index < lane.crates) return { type: 'crate', index: Math.max(0, index) };
  }
  const pile = lane.piles[Math.floor(shot.d / cell)] ?? 0;
  return shot.h <= pile ? { type: 'ground' } : null;
}

export class KanoneLogic extends MatchRules<'kipp' | 'nachbar' | 'haufen'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly lanes: Lane[];
  shots: Shot[] = [];
  private serial = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.lanes = slots.map((slot) => {
      const aim = { deg: 25, stickY: 0, readyAt: 0, wobble: 0, buildAt: 0 };
      const piles = Array.from({ length: KANONE_RULES.cells }, () => 0);
      return { slot, ...aim, towerD: this.place(), crates: KANONE_RULES.crates, piles };
    });
  }

  override get finished(): boolean {
    return super.finished || this.slots.some((slot) => this.board.get(slot) >= KANONE_RULES.goal);
  }

  lane(slot: Slot): Lane | undefined {
    return this.lanes.find((lane) => lane.slot === slot);
  }

  setStick(slot: Slot, y: number): null {
    const lane = this.lane(slot);
    if (lane) lane.stickY = y;
    return null;
  }

  fire(slot: Slot): KanoneEvent | null {
    const lane = this.lane(slot);
    const now = this.clock.time;
    if (!lane || this.finished || now < lane.readyAt) return null;
    lane.readyAt = now + KANONE_RULES.restS;
    this.shots.push({ id: this.serial++, slot, ...launchShot(lane.deg) });
    return { type: 'fire', slot };
  }

  step(dt: number): KanoneEvent[] {
    if (this.finished) return [];
    const R = KANONE_RULES;
    const events: KanoneEvent[] = [];
    this.clock.tick(dt);
    for (const lane of this.lanes) {
      const deg = lane.deg + lane.stickY * R.turnDeg * dt;
      lane.deg = Math.max(R.minDeg, Math.min(R.maxDeg, deg));
      if (lane.buildAt === 0 || this.clock.time < lane.buildAt) continue;
      lane.buildAt = 0;
      lane.crates = R.crates;
      lane.wobble = 0;
      lane.towerD = this.place();
      lane.piles.fill(0);
      events.push({ type: 'tower', lane });
    }
    for (const shot of [...this.shots]) {
      const lane = this.lane(shot.slot);
      const end = lane && flyShot(shot, lane, dt);
      if (!end) continue;
      this.shots = this.shots.filter((other) => other !== shot);
      events.push(end.type === 'crate' ? this.hit(lane, shot, end.index) : this.drop(lane, shot));
    }
    return events;
  }

  private hit(lane: Lane, { d, h }: Shot, index: number): KanoneEvent {
    const R = KANONE_RULES;
    const { slot } = lane;
    lane.wobble += (lane.crates - 1 - index) * R.wobble;
    // Eine einzelne Kiste bleibt nie übrig, sie fällt mit.
    const topples = lane.wobble >= 1 || lane.crates <= 2;
    const points = topples ? lane.crates : 1;
    lane.crates -= points;
    this.board.add(slot, points);
    if (topples) this.tally.count(slot, 'kipp');
    if (lane.crates <= 0) lane.buildAt = this.clock.time + R.rebuildS;
    // Das Würstchen prallt ab und bleibt vor dem Turm liegen.
    this.pileUp(lane, lane.towerD - R.crateHalf - 0.3);
    return { type: topples ? 'topple' : 'hit', slot, lane, d, h, points };
  }

  private drop(lane: Lane, { d, h, slot }: Shot): KanoneEvent {
    const at = { slot, d, h: Math.max(0, h), points: 0 };
    const next = this.lanes[(this.lanes.indexOf(lane) + 1) % this.lanes.length] ?? lane;
    if (d > lane.towerD && lane.buildAt === 0 && next !== lane) {
      this.pileUp(next, next.towerD - KANONE_RULES.crateHalf - 0.3);
      this.tally.count(slot, 'nachbar');
      return { type: 'neighbour', lane: next, ...at };
    }
    this.pileUp(lane, d);
    this.tally.count(slot, 'haufen');
    return { type: 'pile', lane, ...at };
  }

  private pileUp(lane: Lane, d: number): void {
    const { cell, maxPile, pileH } = KANONE_RULES;
    // Ist der Haufen voll, kullert es nach vorn.
    for (let index = Math.floor(d / cell); index >= 3; index--) {
      const old = lane.piles[index] ?? maxPile;
      if (old >= maxPile) continue;
      lane.piles[index] = Math.min(maxPile, old + pileH);
      return;
    }
  }

  private place(): number {
    const [near, far] = KANONE_RULES.distance;
    return near + this.rng.next() * (far - near);
  }
}
