/**
 * Logik von Zähneputz-Wette (rein, MG-057): Schmutz geht nur durch Bewegung ab, jeder gelöste Teil
 * zählt für die Bürste, die ihn löst. Karies-Monster hüpfen auf saubere Zähne und verdrecken sie,
 * bis eine Bürste sie wegschubst.
 */
import {
  createWalker,
  distance,
  MatchRules,
  nearestWithin,
  setWalkerStick,
  stepWalker,
  type Bounds,
  type HighlightRule,
  type Point,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const GEBISS_RULES = {
  halfX: 6.4,
  halfZ: 3.6,
  perRow: 6,
  speed: 7,
  /** So nah (m) an der Zahnmitte putzt die Bürste. */
  reach: 1.05,
  /** Schmutz je Meter Bürstenweg; ein ganz dreckiger Zahn hat 1. */
  scrubPerM: 0.1,
  /** Punkte für einen ganzen Zahn Schmutz, dazu fürs letzte bisschen. */
  dirtPoints: 4,
  shinePoints: 2,
  /** Darunter gilt ein Zahn als blitzblank. */
  shineAt: 0.04,
  monsters: 3,
  lateMonsters: 4,
  /** Schmutz je Sekunde unter einem Monster, Zeit bis zum nächsten Hüpfer (s). */
  soilPerS: 0.5,
  stayS: 2.8,
  hopS: 0.5,
  kickReach: 1,
  kickPoints: 1,
  awayS: 2.5,
} as const;

const JAW: Bounds = { kind: 'rect', halfX: GEBISS_RULES.halfX, halfZ: GEBISS_RULES.halfZ };
const WALK = { speed: GEBISS_RULES.speed, dashFactor: 1, dashS: 0, dashCooldownS: 0 };

export interface Tooth extends Point {
  readonly id: number;
  dirt: number;
}

export interface Brush extends WalkerState {
  readonly slot: Slot;
  /** Bruchteile, die noch keinen ganzen Punkt ergeben. */
  dust: number;
  scrubbing: boolean;
}

export interface Monster {
  readonly id: number;
  tooth: number;
  from: number;
  /** Landet um diese Zeit; davor hüpft es. */
  landAt: number;
  leaveAt: number;
  /** Weggeschubst, bis es wiederkommt. */
  awayUntil: number;
}

export interface GebissEvent {
  readonly type: 'shine' | 'kick' | 'hop';
  readonly slot?: Slot;
  readonly at: Point;
}

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'kick', min: 3, text: (name, n) => `${name} verjagt ${n} Karies-Monster.` },
  {
    kind: 'top',
    stat: 'glanz',
    min: 4,
    text: (name, n) => `${name} poliert ${n} Zähne blitzblank.`,
  },
];

/** Zwei Bögen wie ein offener Mund: oben sechs Zähne, unten sechs. */
export function toothSpot(id: number): Point {
  const { perRow } = GEBISS_RULES;
  const share = ((id % perRow) + 0.5) / perRow - 0.5;
  const bow = 1 - (share * 2) ** 2;
  return { x: share * 11, z: (id < perRow ? 1 : -1) * (0.95 + bow * 1.45) };
}

export class GebissLogic extends MatchRules<'kick' | 'glanz'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly teeth: Tooth[];
  readonly brushes: Brush[];
  readonly monsters: Monster[] = [];

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.teeth = Array.from({ length: GEBISS_RULES.perRow * 2 }, (_, id) => {
      return { id, ...toothSpot(id), dirt: 0.7 + rng.next() * 0.3 };
    });
    this.brushes = slots.map((slot, index) => {
      const x = (index - (slots.length - 1) / 2) * 2.4;
      return { slot, dust: 0, scrubbing: false, ...createWalker(x, 0) };
    });
  }

  brush(slot: Slot): Brush | undefined {
    return this.brushes.find((brush) => brush.slot === slot);
  }

  setStick(slot: Slot, x: number, y: number): void {
    const brush = this.brush(slot);
    if (brush) setWalkerStick(brush, x, y);
  }

  /** Monster, die gerade fest auf einem Zahn sitzen. */
  seated(): Monster[] {
    const now = this.clock.time;
    return this.monsters.filter(({ landAt, awayUntil }) => now >= landAt && now >= awayUntil);
  }

  step(dt: number): GebissEvent[] {
    if (this.finished) return [];
    const events: GebissEvent[] = [];
    this.clock.tick(dt);
    this.stepMonsters(events, dt);
    for (const brush of this.brushes) this.scrub(brush, events, dt);
    return events;
  }

  private stepMonsters(events: GebissEvent[], dt: number): void {
    const R = GEBISS_RULES;
    const now = this.clock.time;
    const wanted = now < 3 ? 0 : this.clock.progress > 0.6 ? R.lateMonsters : R.monsters;
    if (this.monsters.length < wanted) {
      const id = this.monsters.length;
      this.monsters.push({ id, tooth: 0, from: 0, landAt: 0, leaveAt: 0, awayUntil: now });
    }
    for (const monster of this.monsters) {
      if (now < monster.awayUntil) continue;
      if (now >= monster.leaveAt) {
        this.hop(monster, now);
        const tooth = this.teeth[monster.tooth];
        if (tooth) events.push({ type: 'hop', at: tooth });
        continue;
      }
      const tooth = this.teeth[monster.tooth];
      if (tooth && now >= monster.landAt) tooth.dirt = Math.min(1, tooth.dirt + R.soilPerS * dt);
    }
  }

  /** Auf einen der drei saubersten freien Zähne. */
  private hop(monster: Monster, now: number): void {
    const { hopS, stayS } = GEBISS_RULES;
    const taken = new Set(this.monsters.map(({ tooth }) => tooth));
    const free = this.teeth.filter(({ id }) => !taken.has(id)).sort((a, b) => a.dirt - b.dirt);
    monster.from = monster.tooth;
    monster.tooth = this.rng.pick(free.slice(0, 3)).id;
    monster.landAt = now + hopS;
    monster.leaveAt = monster.landAt + stayS;
  }

  private scrub(brush: Brush, events: GebissEvent[], dt: number): void {
    const R = GEBISS_RULES;
    const now = this.clock.time;
    const before = { x: brush.x, z: brush.z };
    stepWalker(brush, dt, now, WALK, JAW);
    const way = distance(before, brush);
    brush.scrubbing = false;
    if (way < 0.01) return;
    for (const monster of this.seated()) {
      const seat = this.teeth[monster.tooth];
      if (!seat || distance(seat, brush) > R.kickReach) continue;
      monster.awayUntil = now + R.awayS;
      monster.leaveAt = monster.awayUntil;
      this.board.add(brush.slot, R.kickPoints);
      this.tally.count(brush.slot, 'kick');
      events.push({ type: 'kick', slot: brush.slot, at: seat });
    }
    const tooth = nearestWithin(this.teeth, brush, R.reach);
    if (!tooth || tooth.dirt <= 0) return;
    const gone = Math.min(tooth.dirt, way * R.scrubPerM);
    tooth.dirt -= gone;
    brush.scrubbing = true;
    brush.dust += gone * R.dirtPoints;
    if (tooth.dirt <= R.shineAt) {
      tooth.dirt = 0;
      brush.dust += R.shinePoints;
      this.tally.count(brush.slot, 'glanz');
      events.push({ type: 'shine', slot: brush.slot, at: tooth });
    }
    const whole = Math.floor(brush.dust);
    brush.dust -= whole;
    this.board.add(brush.slot, whole);
  }
}
