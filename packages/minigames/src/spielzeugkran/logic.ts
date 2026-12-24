/**
 * Logik des Spielzeugkrans (rein, MG-080): Alle stapeln Kisten auf dieselbe Palette. Je höher eine
 * Kiste liegt, desto mehr zählt sie, solange der Turm steht. Wer ihn zum Kippen bringt, verliert
 * seine Kisten darin; die anderen bekommen ihre gutgeschrieben. Ein voller Turm fährt ab.
 */
import {
  balanceStack,
  landingY,
  MatchRules,
  restingOn,
  stackTop,
  type HighlightRule,
  type StackBlock,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const KRAN_RULES = {
  pallet: { x: 0, y: 0, w: 3.6, h: 0.3 },
  crateH: 0.62,
  widths: [0.85, 1.1, 1.4],
  layers: 6,
  /** Fahrweg, Tempo und Beschleunigung des Wagens. */
  halfX: 5,
  speed: 4.4,
  accel: 13,
  /** Pendeln der Kiste am Seil. */
  swing: 15,
  swingLoss: 1.1,
  drag: 0.32,
  hang: 5.6,
  gravity: 15,
  nextS: 1.6,
  bonus: 3,
  truckS: 1.6,
} as const;

export interface Crate extends StackBlock {
  readonly id: number;
  readonly slot: Slot | null;
  readonly layer: number;
}

export interface Crane {
  readonly slot: Slot;
  x: number;
  vx: number;
  stick: number;
  /** Auslenkung der Kiste am Seil und ihr Tempo. */
  sway: number;
  swayV: number;
  /** Breite der hängenden Kiste, `null` = holt gerade eine neue. */
  load: number | null;
  falling: { x: number; y: number; vx: number; vy: number; w: number; id: number } | null;
  nextAt: number;
}

export type KranEvent =
  | { readonly type: 'drop' | 'miss'; readonly slot: Slot; readonly x: number }
  | { readonly type: 'land'; readonly slot: Slot; readonly crate: Crate }
  | {
      readonly type: 'topple';
      readonly slot: Slot;
      readonly crates: Crate[];
      readonly side: 1 | -1;
    }
  | { readonly type: 'truck'; readonly slot: Slot; readonly crates: Crate[] };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'umwurf', min: 2, text: (n, c) => `${n} bringt den Turm ${c}× zu Fall.` },
  { kind: 'top', stat: 'krone', min: 1, text: (n, c) => `${n} setzt ${c}× die oberste Kiste.` },
  { kind: 'top', stat: 'daneben', min: 3, text: (n, c) => `${n} wirft ${c} Kisten daneben.` },
];

export class KranLogic extends MatchRules<'umwurf' | 'krone' | 'daneben'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly cranes: Crane[];
  /** Unten die Palette, darauf die Kisten. */
  tower: Crate[] = [{ ...KRAN_RULES.pallet, id: 0, slot: null, layer: 0 }];
  /** Der Laster ist unterwegs: Solange fällt nichts auf die Palette. */
  truckUntil = 0;
  private banked = new Map<Slot, number>();
  private serial = 1;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.cranes = slots.map((slot, index) => ({
      slot,
      x: (index - (slots.length - 1) / 2) * 2.6,
      ...{ vx: 0, stick: 0, sway: 0, swayV: 0, falling: null, nextAt: 0 },
      load: rng.pick(KRAN_RULES.widths),
    }));
  }

  crane(slot: Slot): Crane | undefined {
    return this.cranes.find((crane) => crane.slot === slot);
  }

  get driving(): boolean {
    return this.clock.time < this.truckUntil;
  }

  setStick(slot: Slot, x: number): null {
    const crane = this.crane(slot);
    if (crane) crane.stick = Math.max(-1, Math.min(1, x));
    return null;
  }

  drop(slot: Slot): KranEvent | null {
    const crane = this.crane(slot);
    if (!crane || crane.load === null || this.finished || this.driving) return null;
    const x = crane.x + crane.sway;
    const [vx, w] = [(crane.vx + crane.swayV) * KRAN_RULES.drag, crane.load];
    crane.falling = { x, y: KRAN_RULES.hang, vx, vy: 0, w, id: this.serial++ };
    crane.load = null;
    return { type: 'drop', slot, x };
  }

  step(dt: number): KranEvent[] {
    if (this.finished) return [];
    const events: KranEvent[] = [];
    this.clock.tick(dt);
    for (const crane of this.cranes) {
      this.drive(crane, dt);
      if (crane.falling) this.fall(crane, dt, events);
      if (crane.load === null && !crane.falling && this.clock.time >= crane.nextAt) {
        crane.load = this.rng.pick(KRAN_RULES.widths);
      }
    }
    return events;
  }

  /** Punkte der Kisten, die noch stehen. */
  pending(slot: Slot): number {
    return this.tower.reduce((sum, crate) => sum + (crate.slot === slot ? crate.layer : 0), 0);
  }

  private drive(crane: Crane, dt: number): void {
    const R = KRAN_RULES;
    const want = crane.stick * R.speed - crane.vx;
    let push = Math.max(-R.accel * dt, Math.min(R.accel * dt, want));
    const x = crane.x + (crane.vx + push) * dt;
    if (Math.abs(x) > R.halfX) push = -crane.vx;
    crane.vx += push;
    crane.x = Math.max(-R.halfX, Math.min(R.halfX, x));
    crane.swayV += -crane.sway * R.swing * dt - push * 0.55;
    crane.swayV *= Math.max(0, 1 - R.swingLoss * dt);
    crane.sway += crane.swayV * dt;
  }

  private fall(crane: Crane, dt: number, events: KranEvent[]): void {
    const { falling, slot } = crane;
    if (!falling) return;
    const R = KRAN_RULES;
    falling.vy -= R.gravity * dt;
    falling.y += falling.vy * dt;
    falling.x += falling.vx * dt;
    const ground = landingY(this.tower, falling.x, falling.w);
    if (falling.y > (ground ?? 0)) return;
    const { id, w, x } = falling;
    crane.falling = null;
    crane.nextAt = this.clock.time + R.nextS;
    if (ground === null || this.driving) {
      this.tally.count(slot, 'daneben');
      events.push({ type: 'miss', slot, x });
      return;
    }
    const layer = Math.round((ground - R.pallet.h) / R.crateH) + 1;
    const crate = { id, slot, layer, x, y: ground, w, h: R.crateH };
    this.tower.push(crate);
    events.push({ type: 'land', slot, crate });
    this.settle(slot, events);
    if (layer >= R.layers && this.tower.includes(crate)) this.collect(slot, events);
    this.tot();
  }

  /** Kippt etwas, zahlt, wer die letzte Kiste geworfen hat. */
  private settle(by: Slot, events: KranEvent[]): void {
    const crates: Crate[] = [];
    let side: 1 | -1 = 1;
    for (;;) {
      const { topples } = balanceStack(this.tower);
      if (!topples || topples.block.slot === null) break;
      const gone = restingOn(this.tower, topples.block);
      side = topples.side;
      crates.push(...gone);
      this.tower = this.tower.filter((crate) => !gone.includes(crate));
    }
    if (crates.length === 0) return;
    if (crates.length > 1) this.tally.count(by, 'umwurf');
    for (const crate of crates) if (crate.slot !== by) this.bank(crate);
    events.push({ type: 'topple', slot: by, crates, side });
  }

  private collect(by: Slot, events: KranEvent[]): void {
    const crates = this.tower.filter(({ slot }) => slot !== null);
    for (const crate of crates) this.bank(crate);
    this.banked.set(by, (this.banked.get(by) ?? 0) + KRAN_RULES.bonus);
    this.tally.count(by, 'krone');
    this.tower = this.tower.filter(({ slot }) => slot === null);
    this.truckUntil = this.clock.time + KRAN_RULES.truckS;
    events.push({ type: 'truck', slot: by, crates });
  }

  private bank({ layer, slot }: Crate): void {
    if (slot !== null) this.banked.set(slot, (this.banked.get(slot) ?? 0) + layer);
  }

  private tot(): void {
    for (const slot of this.slots) {
      this.board.set(slot, (this.banked.get(slot) ?? 0) + this.pending(slot));
    }
  }

  /** Höhe des Turms über der Palette. */
  get height(): number {
    return stackTop(this.tower) - KRAN_RULES.pallet.h;
  }
}
