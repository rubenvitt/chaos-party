/**
 * Logik von Eiszapfen-Tauwetter (rein, MG-019): Die Höhle ist ein Raster. Zapfen fallen
 * angekündigt auf freie Felder und bleiben dort als Hindernis stecken. Wer getroffen wird,
 * verliert ein Herz und wird auf ein freies Nachbarfeld geschubst. Sind zu wenige Felder frei,
 * taut der älteste Zapfen weg. Punkte: Zehntelsekunden im Spiel und Kristalle.
 */
import {
  HazardField,
  MatchRules,
  createWalker,
  loseHeart,
  resolveBumps,
  setWalkerStick,
  stepWalker,
  stunWalker,
  type Bounds,
  type Hazard,
  type HeartState,
  type HighlightRule,
  type Point,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const HOEHLE_RULES = {
  cols: 9,
  rows: 6,
  cell: 1.5,
  speed: 4.4,
  bodyRadius: 0.36,
  hearts: 3,
  graceS: 1.6,
  stunS: 0.5,
  warnS: 1.25,
  finaleWarnS: 0.95,
  /** Abstand der Zapfen am Anfang und am Ende. */
  everyS: [0.95, 0.45],
  aimChance: 0.5,
  /** So viele Felder bleiben mindestens frei. */
  minFree: 26,
  crystalEveryS: 1.7,
  crystalPoints: 20,
  maxCrystals: 3,
  finaleS: 9,
} as const;

const { cols, rows, cell } = HOEHLE_RULES;
export const CAVE = { halfX: (cols * cell) / 2, halfZ: (rows * cell) / 2 } as const;
const BOUNDS: Bounds = {
  kind: 'rect',
  halfX: CAVE.halfX - HOEHLE_RULES.bodyRadius,
  halfZ: CAVE.halfZ - HOEHLE_RULES.bodyRadius,
};
const WALK = { speed: HOEHLE_RULES.speed, dashFactor: 1, dashS: 0, dashCooldownS: 0 };
const BUMP = { bodyRadius: HOEHLE_RULES.bodyRadius, knockback: 0, stunS: 0 };

export interface Caver extends WalkerState, HeartState {
  readonly slot: Slot;
}

/** Steckender Zapfen auf Feld `index`. */
export interface Block {
  readonly index: number;
  readonly since: number;
}

export interface Crystal {
  readonly index: number;
  readonly bornAt: number;
}

export type HoehleEvent =
  | { readonly type: 'warn' | 'finale' }
  | { readonly type: 'impact' | 'melt' | 'crystal'; readonly index: number }
  | { readonly type: 'hit' | 'collect'; readonly who: Caver };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'kristall', min: 3, text: (name, n) => `${name} birgt ${n} Kristalle.` },
  { kind: 'top', stat: 'beule', min: 2, text: (name, n) => `${name} hat ${n} Beulen vom Eis.` },
  { kind: 'last', stat: 'beule', text: (name) => `${name} erwischt der letzte Zapfen.` },
];

/** Mitte eines Felds. */
export function cellCenter(index: number): Point {
  const col = index % cols;
  const row = Math.floor(index / cols);
  return { x: (col - (cols - 1) / 2) * cell, z: (row - (rows - 1) / 2) * cell };
}

/** Feld unter einem Punkt (am Rand das nächste). */
export function cellAt({ x, z }: Point): number {
  const clamp = (value: number, max: number) => Math.max(0, Math.min(max, Math.floor(value)));
  return clamp(z / cell + rows / 2, rows - 1) * cols + clamp(x / cell + cols / 2, cols - 1);
}

export function neighbours(index: number): number[] {
  const col = index % cols;
  const row = Math.floor(index / cols);
  return [
    ...(col > 0 ? [index - 1] : []),
    ...(col < cols - 1 ? [index + 1] : []),
    ...(row > 0 ? [index - cols] : []),
    ...(row < rows - 1 ? [index + cols] : []),
  ];
}

export class HoehleLogic extends MatchRules<'kristall' | 'beule'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly cavers: Caver[];
  /** Fallende Zapfen; `kind` ist die Nummer des Felds. */
  readonly falling = new HazardField<`${number}`>();
  readonly blocks: Block[] = [];
  readonly crystals: Crystal[] = [];
  private nextFallAt = 0.8;
  private nextCrystalAt = 1.2;
  private tenths = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, HOEHLE_RULES.finaleS);
    this.cavers = slots.map((slot, index) => {
      const x = ((index + 0.5) / slots.length - 0.5) * 9;
      const hearts = HOEHLE_RULES.hearts;
      return { slot, ...createWalker(x, index % 2 ? 0.75 : -0.75), hearts, safeUntil: 0 };
    });
  }

  caver(slot: Slot): Caver | undefined {
    return this.cavers.find((who) => who.slot === slot);
  }

  setStick(slot: Slot, x: number, y: number): void {
    const who = this.caver(slot);
    if (who) setWalkerStick(who, x, y);
  }

  isBlocked(index: number): boolean {
    return this.blocks.some((block) => block.index === index);
  }

  /** Feld, auf das ein Zapfen fällt. */
  cellOf(hazard: Hazard<`${number}`>): number {
    return Number(hazard.kind);
  }

  step(dt: number): HoehleEvent[] {
    if (this.finished) return [];
    const { clock } = this;
    const events: HoehleEvent[] = [];
    if (clock.tick(dt).finaleStarted) events.push({ type: 'finale' });
    const now = clock.time;
    this.drop(now, events);
    const alive = this.cavers.filter((who) => who.hearts > 0);
    for (const who of alive) stepWalker(who, dt, now, WALK, BOUNDS);
    resolveBumps(alive, now, BUMP, BOUNDS);
    for (const change of this.falling.update(now)) {
      if (change.type === 'active') this.impact(this.cellOf(change.hazard), alive, now, events);
    }
    for (const who of alive) this.pushOut(who);
    this.gather(alive, now, events);
    for (const tenths = Math.floor(now * 10 + 1e-6); this.tenths < tenths; this.tenths++) {
      for (const who of alive) if (who.hearts > 0) this.board.add(who.slot, 1);
    }
    return events;
  }

  private free(): number[] {
    const taken = new Set(this.blocks.map((block) => block.index));
    for (const hazard of this.falling.hazards) taken.add(this.cellOf(hazard));
    return Array.from({ length: cols * rows }, (_, index) => index).filter((i) => !taken.has(i));
  }

  private pick(list: readonly number[]): number | undefined {
    return list[Math.floor(this.rng.next() * list.length)];
  }

  /** Kündigt den nächsten Zapfen an, gern über oder neben einer Figur. */
  private drop(now: number, events: HoehleEvent[]): void {
    const { everyS, warnS, finaleWarnS, aimChance, minFree } = HOEHLE_RULES;
    const { clock, rng } = this;
    if (now < this.nextFallAt || !clock.fitsBeforeEnd(warnS)) return;
    this.nextFallAt = now + everyS[0] + (everyS[1] - everyS[0]) * clock.progress;
    const free = this.free();
    if (free.length <= minFree) {
      const oldest = this.blocks.shift();
      if (oldest) events.push({ type: 'melt', index: oldest.index });
    }
    const alive = this.cavers.filter((who) => who.hearts > 0);
    const prey = alive[Math.floor(rng.next() * alive.length)];
    let target = this.pick(free);
    if (prey && rng.next() < aimChance) {
      const own = cellAt(prey);
      target = this.pick([own, own, ...neighbours(own)].filter((i) => free.includes(i))) ?? target;
    }
    if (target === undefined) return;
    const shape = { kind: 'circle', ...cellCenter(target), radius: cell / 2 } as const;
    this.falling.add(`${target}`, shape, now, clock.finale ? finaleWarnS : warnS, 0.05);
    events.push({ type: 'warn' });
  }

  private impact(index: number, alive: readonly Caver[], now: number, events: HoehleEvent[]): void {
    this.blocks.push({ index, since: now });
    events.push({ type: 'impact', index });
    const lost = this.crystals.findIndex((crystal) => crystal.index === index);
    if (lost >= 0) this.crystals.splice(lost, 1);
    const center = cellCenter(index);
    for (const who of alive) {
      const reach = cell / 2 + 0.12;
      if (Math.abs(who.x - center.x) > reach || Math.abs(who.z - center.z) > reach) continue;
      if (loseHeart(who, now, HOEHLE_RULES.graceS)) {
        stunWalker(who, now, HOEHLE_RULES.stunS);
        this.tally.count(who.slot, 'beule');
        events.push({ type: 'hit', who });
      }
    }
  }

  /** Hält Figuren aus steckenden Zapfen heraus; mittendrin geht es aufs nächste freie Feld. */
  private pushOut(who: Caver): void {
    const own = cellAt(who);
    if (this.isBlocked(own)) {
      const gap = (i: number) => {
        const center = cellCenter(i);
        return Math.hypot(center.x - who.x, center.z - who.z);
      };
      const near = neighbours(own).filter((i) => !this.isBlocked(i));
      const open = near.length > 0 ? near : this.free();
      const next = open.sort((a, b) => gap(a) - gap(b))[0];
      if (next === undefined) return;
      const [from, to] = [cellCenter(own), cellCenter(next)];
      if (near.length === 0) Object.assign(who, to);
      // Knapp ins freie Feld hinein, seitlich bleibt die Figur, wo sie war.
      const edge = cell / 2 + HOEHLE_RULES.bodyRadius + 1e-3;
      if (to.x !== from.x) who.x = from.x + Math.sign(to.x - from.x) * edge;
      if (to.z !== from.z) who.z = from.z + Math.sign(to.z - from.z) * edge;
    }
    for (const block of this.blocks) {
      const center = cellCenter(block.index);
      const nx = Math.max(center.x - cell / 2, Math.min(center.x + cell / 2, who.x));
      const nz = Math.max(center.z - cell / 2, Math.min(center.z + cell / 2, who.z));
      const [dx, dz] = [who.x - nx, who.z - nz];
      const d = Math.hypot(dx, dz);
      if (d >= HOEHLE_RULES.bodyRadius || d < 1e-6) continue;
      who.x = nx + (dx / d) * HOEHLE_RULES.bodyRadius;
      who.z = nz + (dz / d) * HOEHLE_RULES.bodyRadius;
    }
  }

  private gather(alive: readonly Caver[], now: number, events: HoehleEvent[]): void {
    if (now >= this.nextCrystalAt) {
      this.nextCrystalAt = now + HOEHLE_RULES.crystalEveryS;
      const near = new Set(alive.map((who) => cellAt(who)));
      const taken = new Set(this.crystals.map((crystal) => crystal.index));
      const index = this.pick(this.free().filter((i) => !near.has(i) && !taken.has(i)));
      if (index !== undefined && this.crystals.length < HOEHLE_RULES.maxCrystals) {
        this.crystals.push({ index, bornAt: now });
        events.push({ type: 'crystal', index });
      }
    }
    for (const who of alive) {
      const at = this.crystals.findIndex((crystal) => {
        const center = cellCenter(crystal.index);
        return Math.hypot(center.x - who.x, center.z - who.z) < 0.7;
      });
      if (at < 0 || who.hearts <= 0) continue;
      this.crystals.splice(at, 1);
      this.board.add(who.slot, HOEHLE_RULES.crystalPoints);
      this.tally.count(who.slot, 'kristall');
      events.push({ type: 'collect', who });
    }
  }
}
