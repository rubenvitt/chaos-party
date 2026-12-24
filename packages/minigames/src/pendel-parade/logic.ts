/**
 * Logik von Pendel-Parade (rein, MG-013): Fünf Pendel schwingen quer über einen Steg zwischen zwei
 * Ufern. Punkte gibt es für jedes Pendel, an dem man in dieser Überquerung erstmals vorbei ist, und
 * für jedes erreichte Ufer. Wer getroffen wird, fällt ins Wasser und beginnt am letzten Ufer neu.
 * Ein Pendel wechselt den Takt nur ganz oben: Es blinkt, hält an und schwingt anders weiter.
 */
import {
  MatchRules,
  setLaneStick,
  stepLane,
  type HighlightRule,
  type LaneWalker,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const PENDEL_RULES = {
  /** Steg von Ufer zu Ufer; ab `bankX` steht man sicher. */
  halfX: 8.4,
  bankX: 7.2,
  speed: 4.6,
  pendulums: [-5.6, -2.8, 0, 2.8, 5.6],
  amplitude: 3.8,
  bobRadius: 0.75,
  bodyRadius: 0.35,
  /** Dauer einer ganzen Schwingung; am Ende schneller. */
  periods: [2.1, 2.5, 3],
  finalePeriod: 1.7,
  changeEveryS: 2.6,
  /** So lange hängt ein Pendel beim Taktwechsel oben fest. */
  holdS: [0.35, 0.7, 1.05],
  splashS: 1.5,
  passPoints: 1,
  bankPoints: 3,
  finaleS: 9,
} as const;

export interface Pendulum {
  readonly index: number;
  readonly x: number;
  /** Winkel der Schwingung (Radiant); ±π/2 = ganz außen. */
  phase: number;
  period: number;
  /** Angekündigter neuer Takt (blinkt), wirkt am nächsten Umkehrpunkt. */
  next: number | null;
  holdUntil: number;
}

export interface Crosser extends LaneWalker {
  readonly slot: Slot;
  /** Eigene Spur, damit sich die Figuren nicht verdecken. */
  readonly z: number;
  /** Laufrichtung dieser Überquerung und wie viele Pendel schon geschafft sind. */
  goal: 1 | -1;
  passed: number;
  outUntil: number;
}

export type PendelEvent =
  | { readonly type: 'warn'; readonly pendulum: Pendulum }
  | { readonly type: 'pass' | 'bank'; readonly who: Crosser }
  | { readonly type: 'splash'; readonly who: Crosser; readonly x: number }
  | { readonly type: 'finale' };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'ufer', min: 3, text: (name, n) => `${name} schafft den Steg ${n}×.` },
  { kind: 'top', stat: 'platsch', min: 3, text: (name, n) => `${name} landet ${n}× im Wasser.` },
  { kind: 'last', stat: 'platsch', text: (name) => `${name} nimmt das letzte Bad.` },
];

const QUARTER = Math.PI / 2;

/** Lage der Kugel quer zum Steg. */
export function bobZ(phase: number): number {
  return Math.sin(phase) * PENDEL_RULES.amplitude;
}

/** Trifft die Kugel in dieser Phase jemanden auf der Spur `z`? */
export function sweeps(phase: number, z: number, margin = 0): boolean {
  const { bobRadius, bodyRadius } = PENDEL_RULES;
  return Math.abs(bobZ(phase) - z) < bobRadius + bodyRadius + margin;
}

export class PendelLogic extends MatchRules<'ufer' | 'platsch'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly pendulums: Pendulum[];
  readonly crossers: Crosser[];
  private nextChangeAt = 3;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, PENDEL_RULES.finaleS);
    this.pendulums = PENDEL_RULES.pendulums.map((x, index) => {
      const phase = rng.next() * Math.PI * 2;
      return { index, x, phase, period: this.pick(PENDEL_RULES.periods), next: null, holdUntil: 0 };
    });
    this.crossers = slots.map((slot, index) => {
      const z = (index - (slots.length - 1) / 2) * 0.72;
      const goal = index % 2 === 0 ? 1 : -1;
      const start = { x: -goal * (PENDEL_RULES.halfX - 0.4), facing: goal, stickX: 0 } as const;
      return { slot, z, goal, passed: 0, outUntil: 0, ...start };
    });
  }

  crosser(slot: Slot): Crosser | undefined {
    return this.crossers.find((who) => who.slot === slot);
  }

  setStick(slot: Slot, x: number): void {
    const who = this.crosser(slot);
    if (who) setLaneStick(who, x);
  }

  isOut(who: Crosser): boolean {
    return this.clock.time < who.outUntil;
  }

  step(dt: number): PendelEvent[] {
    if (this.finished) return [];
    const { clock } = this;
    const events: PendelEvent[] = [];
    if (clock.tick(dt).finaleStarted) {
      events.push({ type: 'finale' });
      for (const pendulum of this.pendulums) pendulum.next = PENDEL_RULES.finalePeriod;
    }
    const now = clock.time;
    if (!clock.finale && now >= this.nextChangeAt) this.announce(events);
    for (const pendulum of this.pendulums) this.swing(pendulum, now, dt);
    for (const who of this.crossers) if (now >= who.outUntil) this.walk(who, now, dt, events);
    return events;
  }

  private pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.rng.next() * list.length)] as T;
  }

  /** Kündigt den Taktwechsel eines Pendels an. */
  private announce(events: PendelEvent[]): void {
    this.nextChangeAt += PENDEL_RULES.changeEveryS;
    const pendulum = this.pick(this.pendulums);
    if (pendulum.next !== null) return;
    pendulum.next = this.pick(PENDEL_RULES.periods.filter((p) => p !== pendulum.period));
    events.push({ type: 'warn', pendulum });
  }

  private swing(pendulum: Pendulum, now: number, dt: number): void {
    if (now < pendulum.holdUntil) return;
    const before = pendulum.phase;
    pendulum.phase += (dt * Math.PI * 2) / pendulum.period;
    // Umkehrpunkte liegen bei π/2 + n·π.
    const turn = Math.ceil((before - QUARTER) / Math.PI) * Math.PI + QUARTER;
    if (pendulum.next === null || pendulum.phase < turn) return;
    pendulum.phase = turn + 1e-6;
    pendulum.period = pendulum.next;
    pendulum.next = null;
    pendulum.holdUntil = now + (this.clock.finale ? 0 : this.pick(PENDEL_RULES.holdS));
  }

  private walk(who: Crosser, now: number, dt: number, events: PendelEvent[]): void {
    const { speed, halfX, bankX, bobRadius, bodyRadius, passPoints, bankPoints } = PENDEL_RULES;
    stepLane(who, dt, speed, halfX);
    const reach = bobRadius + bodyRadius;
    const hit = this.pendulums.some(
      ({ x, phase }) => Math.hypot(x - who.x, bobZ(phase) - who.z) < reach,
    );
    if (hit) {
      events.push({ type: 'splash', who, x: who.x });
      this.tally.count(who.slot, 'platsch');
      who.outUntil = now + PENDEL_RULES.splashS;
      who.x = -who.goal * (halfX - 0.4);
      who.facing = who.goal;
      return;
    }
    const passed = this.pendulums.filter((p) => (who.x - p.x) * who.goal > reach).length;
    if (passed > who.passed) {
      this.board.add(who.slot, (passed - who.passed) * passPoints);
      who.passed = passed;
      events.push({ type: 'pass', who });
    }
    if (who.x * who.goal < bankX) return;
    this.board.add(who.slot, bankPoints);
    this.tally.count(who.slot, 'ufer');
    who.goal = who.goal === 1 ? -1 : 1;
    who.passed = 0;
    events.push({ type: 'bank', who });
  }
}
