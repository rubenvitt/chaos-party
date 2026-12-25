/**
 * Logik von Schneeengel (rein, MG-123): Das Plateau ist ein Raster aus Schnee, glatt oder
 * zertrampelt. Wer läuft, zertrampelt das Feld unter sich. A legt einen Engel ein Stück voraus:
 * Punkte nach dem Anteil glatter Felder darunter, danach ist die Stelle benutzt. Schneeschauer
 * (angekündigt) und die Zeit machen den Schnee wieder glatt.
 */
import {
  HazardField,
  MatchRules,
  Raster,
  aheadOf,
  arenaLayout,
  clampToBounds,
  createWalker,
  resolveBumps,
  setWalkerStick,
  shapeContains,
  stepWalker,
  stunWalker,
  type Hazard,
  type HighlightRule,
  type Point,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const ENGEL_RULES = {
  cols: 13,
  rows: 10,
  speed: 3.6,
  dashFactor: 1,
  dashS: 0,
  dashCooldownS: 0,
  /** So weit voraus liegt die Mitte des Engels, so groß ist er. */
  reach: 1.7,
  radius: 1.3,
  layS: 1.2,
  /** Punkte ab diesem Anteil glatter Felder (bestes zuerst). */
  grades: [
    [0.99, 5],
    [0.8, 3],
    [0.6, 2],
    [0.4, 1],
  ],
  healS: 20,
  flurryFirstS: 7,
  flurryEveryS: 8,
  flurryWarnS: 1.8,
  flurryS: 1.2,
  flurryRadius: 2.7,
} as const;

const BUMPS = { bodyRadius: 0.45, knockback: 0, stunS: 0 } as const;

export const SNOW = new Raster(ENGEL_RULES.cols, ENGEL_RULES.rows);
export const ENGEL_ARENA = arenaLayout({
  form: 'insel',
  halfX: ENGEL_RULES.cols / 2,
  halfZ: ENGEL_RULES.rows / 2,
  height: 0.8,
});
/** Der Engel soll ganz auf dem Plateau liegen. */
const LAY_BOUNDS = {
  kind: 'rect',
  halfX: ENGEL_RULES.cols / 2 - 1,
  halfZ: ENGEL_RULES.rows / 2 - 1,
} as const;

export interface Angel {
  readonly id: number;
  readonly slot: Slot;
  readonly x: number;
  readonly z: number;
  readonly heading: number;
  readonly at: number;
  readonly points: number;
}

export type Stomper = WalkerState & { readonly slot: Slot; layUntil: number };

export type EngelEvent =
  | { type: 'angel'; angel: Angel }
  | { type: 'flurry'; phase: 'warn' | 'active' | 'over'; hazard: Hazard<'schauer'> };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'perfekt', text: (name, n) => `${name} legt ${n}× einen makellosen Engel.` },
  { kind: 'top', stat: 'engel', min: 5, text: (name, n) => `${name} fällt ${n}× in den Schnee.` },
  { kind: 'top', stat: 'matsch', min: 2, text: (name, n) => `${name} landet ${n}× im Matsch.` },
];

export class EngelLogic extends MatchRules<'perfekt' | 'engel' | 'matsch'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly stompers: Stomper[];
  /** Wann ein Feld wieder glatt ist; `0` = glatt. */
  readonly rough: number[] = new Array<number>(SNOW.size).fill(0);
  readonly angels: Angel[] = [];
  readonly flurries = new HazardField<'schauer'>();
  private nextFlurryAt: number = ENGEL_RULES.flurryFirstS;
  private angelCount = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.stompers = slots.map((slot, index) => {
      const sx = index % 3 === 0 ? -1 : 1;
      const sz = index < 2 ? -sx : sx;
      const at = { x: sx * 4.5, z: sz * 3 };
      return { slot, layUntil: 0, ...createWalker(at.x, at.z, Math.atan2(-at.x, -at.z)) };
    });
  }

  stomper(slot: Slot): Stomper | undefined {
    return this.stompers.find((stomper) => stomper.slot === slot);
  }

  setStick(slot: Slot, x: number, y: number): void {
    const stomper = this.stomper(slot);
    if (stomper) setWalkerStick(stomper, x, y);
  }

  /** Felder unter einem Engel mit Mitte `at`. */
  under(at: Point): number[] {
    return SNOW.within(at.x, at.z, ENGEL_RULES.radius);
  }

  smooth(cell: number): boolean {
    return (this.rough[cell] ?? 0) <= this.clock.time;
  }

  /** Was ein Engel mit Mitte `at` jetzt wert wäre. */
  worth(at: Point): number {
    const cells = this.under(at);
    const share = cells.filter((cell) => this.smooth(cell)).length / Math.max(1, cells.length);
    return ENGEL_RULES.grades.find(([from]) => share >= from)?.[1] ?? 0;
  }

  /** Wo der Engel läge, wenn `stomper` sich jetzt fallen lässt. */
  landing(stomper: WalkerState): { x: number; z: number } {
    const { x, z } = aheadOf(stomper, ENGEL_RULES.reach);
    return clampToBounds(x, z, LAY_BOUNDS);
  }

  /** A: nach vorn fallen lassen. */
  lay(slot: Slot): EngelEvent | null {
    const stomper = this.stomper(slot);
    const now = this.clock.time;
    if (!stomper || this.finished || now < stomper.layUntil) return null;
    const at = this.landing(stomper);
    const points = this.worth(at);
    const angel = { id: ++this.angelCount, slot, ...at, heading: stomper.heading, at: now, points };
    this.angels.push(angel);
    for (const cell of this.under(at)) this.trample(cell);
    stomper.x = at.x;
    stomper.z = at.z;
    stomper.layUntil = now + ENGEL_RULES.layS;
    stunWalker(stomper, now, ENGEL_RULES.layS);
    this.board.add(slot, points);
    this.tally.count(slot, 'engel');
    if (points === ENGEL_RULES.grades[0][1]) this.tally.count(slot, 'perfekt');
    if (points === 0) this.tally.count(slot, 'matsch');
    return { type: 'angel', angel };
  }

  step(dt: number): EngelEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: EngelEvent[] = [];
    if (now >= this.nextFlurryAt) {
      const { flurryEveryS, flurryWarnS, flurryS, flurryRadius: radius } = ENGEL_RULES;
      this.nextFlurryAt += flurryEveryS;
      if (this.clock.fitsBeforeEnd(flurryWarnS)) {
        const { x, z } = SNOW.center(this.rng.int(0, SNOW.size - 1));
        const shape = { kind: 'circle', ...clampToBounds(x, z, LAY_BOUNDS), radius } as const;
        const hazard = this.flurries.add('schauer', shape, now, flurryWarnS, flurryS);
        events.push({ type: 'flurry', phase: 'warn', hazard });
      }
    }
    for (const { type, hazard } of this.flurries.update(now)) {
      events.push({ type: 'flurry', phase: type, hazard });
    }
    for (const stomper of this.stompers) {
      stepWalker(stomper, dt, now, ENGEL_RULES, ENGEL_ARENA.bounds);
    }
    resolveBumps(this.stompers, now, BUMPS, ENGEL_ARENA.bounds);
    for (const stomper of this.stompers) this.trample(SNOW.at(stomper.x, stomper.z));
    for (const { shape, phase } of this.flurries.hazards) {
      if (phase !== 'active') continue;
      for (const cell of SNOW.where((center) => shapeContains(shape, center))) this.rough[cell] = 0;
    }
    // Ein Engel verschwindet, wenn der Schnee in seiner Mitte wieder glatt ist.
    for (let index = this.angels.length - 1; index >= 0; index--) {
      const angel = this.angels[index];
      if (angel && angel.at < now && this.smooth(SNOW.at(angel.x, angel.z))) {
        this.angels.splice(index, 1);
      }
    }
    return events;
  }

  private trample(cell: number): void {
    this.rough[cell] = this.clock.time + ENGEL_RULES.healS;
  }
}
