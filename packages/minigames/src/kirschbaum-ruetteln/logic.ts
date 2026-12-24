/**
 * Logik von Kirschbaum-Rütteln (rein, MG-201): Jeder sitzt unten am Hang vor seiner Bahn, oben
 * hängt sein Ast. A schüttelt alle reifen Kirschen herunter; sie rollen den Hang hinab, prallen
 * an Wurzeln und aneinander vorbei in Nachbarbahnen. B streckt die Schüssel aus: Sie fängt
 * breiter, neigt sich aber immer weiter, umso schneller, je voller sie ist. Zu schief schwappen
 * Kirschen heraus. Es zählt, was am Ende in der Schüssel liegt.
 */
import { MatchRules, type HighlightRule, type Point } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const KIRSCH_RULES = {
  laneGap: 3.3,
  /** Hang: Ast oben, Schüssel unten (z). */
  branchZ: 4.6,
  bowlZ: -3.4,
  endZ: -4.8,
  /** Reifen: eine Kirsche je `ripenS`, höchstens `maxRipe` am Ast. */
  ripenS: 0.62,
  maxRipe: 7,
  shakeS: 0.35,
  /** Rollen: Hangabtrieb, Dämpfung, seitliche Streuung beim Fallen. */
  slope: 6,
  drag: 0.9,
  scatter: 1.7,
  cherryRadius: 0.2,
  rootRadius: 0.36,
  bounce: 0.55,
  /** Fangbreite (halb) der ruhigen und der ausgestreckten Schüssel. */
  narrow: 0.42,
  wide: 1.15,
  /** Neigung je s beim Ausstrecken, Zuschlag je Kirsche, Zurückpendeln. */
  tiltUp: 0.42,
  tiltLoad: 0.022,
  tiltBack: 1.6,
  spillFrom: 0.8,
  spillEveryS: 0.22,
  finaleS: 9,
} as const;

export interface Picker {
  readonly slot: Slot;
  readonly x: number;
  /** Kirschen am Ast (Bruchteile reifen). */
  ripe: number;
  shakeUntil: number;
  reaching: boolean;
  /** Neigung 0–1. */
  tilt: number;
  spillAt: number;
}

export interface Cherry {
  readonly id: number;
  readonly from: Slot;
  x: number;
  z: number;
  vx: number;
  vz: number;
}

export type KirschEvent =
  | { readonly type: 'shake'; readonly who: Picker; readonly count: number }
  | { readonly type: 'catch'; readonly who: Picker; readonly cherry: Cherry }
  | { readonly type: 'spill'; readonly who: Picker }
  | { readonly type: 'lost'; readonly cherry: Cherry }
  | { readonly type: 'finale' };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'fremd', min: 4, text: (name, n) => `${name} fängt ${n} fremde Kirschen.` },
  { kind: 'top', stat: 'schwapp', min: 3, text: (name, n) => `${name} verschüttet ${n} Kirschen.` },
  {
    kind: 'top',
    stat: 'schwung',
    min: 6,
    text: (name, n) => `${name} rüttelt ${n} auf einmal los.`,
  },
];

export class KirschLogic extends MatchRules<'fremd' | 'schwapp' | 'schwung'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly pickers: Picker[];
  readonly cherries: Cherry[] = [];
  readonly roots: readonly Point[];
  private nextId = 1;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, KIRSCH_RULES.finaleS);
    const { laneGap } = KIRSCH_RULES;
    this.pickers = slots.map((slot, index) => {
      const x = (index - (slots.length - 1) / 2) * laneGap;
      return { slot, x, ripe: 2, shakeUntil: 0, reaching: false, tilt: 0, spillAt: 0 };
    });
    // Wurzeln in drei versetzten Reihen, jede Partie etwas anders. Nachbarbahnen sind gespiegelt:
    // Zusammen mit den Wänden am Rand hat so jeder Platz gleich gute Karten.
    const shift = (rng.next() - 0.5) * 0.9;
    const offsets = [shift - 0.55, -shift, shift + 0.55];
    this.roots = [2.6, 0.7, -1.2].flatMap((z, row) =>
      this.pickers.map(({ x }, lane) => {
        const offset = offsets[row] ?? 0;
        return { x: x + (lane % 2 === 0 ? offset : -offset), z };
      }),
    );
  }

  /** Halbe Breite des Hangs. */
  get halfX(): number {
    return (this.slots.length * KIRSCH_RULES.laneGap) / 2;
  }

  picker(slot: Slot): Picker | undefined {
    return this.pickers.find((picker) => picker.slot === slot);
  }

  bowl(slot: Slot): number {
    return this.board.get(slot);
  }

  /** Halbe Fangbreite: schmal, solange gerüttelt wird oder die Schüssel ruht. */
  reach(who: Picker): number {
    const busy = this.clock.time < who.shakeUntil;
    return who.reaching && !busy ? KIRSCH_RULES.wide : KIRSCH_RULES.narrow;
  }

  /** B gedrückt/losgelassen: Schüssel ausstrecken oder an den Bauch ziehen. */
  setReaching(slot: Slot, reaching: boolean): void {
    const who = this.picker(slot);
    if (who) who.reaching = reaching;
  }

  /** A: am eigenen Ast rütteln. */
  shake(slot: Slot): KirschEvent | null {
    const who = this.picker(slot);
    const now = this.clock.time;
    if (!who || this.finished || now < who.shakeUntil) return null;
    const count = Math.floor(who.ripe);
    who.shakeUntil = now + KIRSCH_RULES.shakeS;
    if (count === 0) return null;
    who.ripe -= count;
    this.tally.peak(slot, 'schwung', count);
    for (let n = 0; n < count; n++) {
      const spread = () => this.rng.next() * 2 - 1;
      const x = who.x + spread() * 1.1;
      const vx = spread() * KIRSCH_RULES.scatter;
      const z = KIRSCH_RULES.branchZ - this.rng.next() * 0.9;
      this.cherries.push({ id: this.nextId++, from: slot, x, z, vx, vz: -this.rng.next() * 1.5 });
    }
    return { type: 'shake', who, count };
  }

  step(dt: number): KirschEvent[] {
    if (this.finished) return [];
    const { clock } = this;
    const { ripenS, maxRipe } = KIRSCH_RULES;
    const events: KirschEvent[] = [];
    if (clock.tick(dt).finaleStarted) events.push({ type: 'finale' });
    const rate = (clock.finale ? 1.6 : 1) / ripenS;
    for (const who of this.pickers) {
      who.ripe = Math.min(maxRipe, who.ripe + rate * dt);
      this.balance(who, dt, events);
    }
    for (const cherry of [...this.cherries]) this.roll(cherry, dt, events);
    return events;
  }

  /** Neigung der Schüssel; zu schief schwappt alle paar Zehntel eine Kirsche heraus. */
  private balance(who: Picker, dt: number, events: KirschEvent[]): void {
    const { tiltUp, tiltLoad, tiltBack, spillFrom, spillEveryS } = KIRSCH_RULES;
    const rate = who.reaching ? tiltUp + tiltLoad * this.bowl(who.slot) : -tiltBack;
    who.tilt = Math.max(0, Math.min(1, who.tilt + rate * dt));
    const now = this.clock.time;
    if (who.tilt < spillFrom || now < who.spillAt || this.bowl(who.slot) === 0) return;
    who.spillAt = now + spillEveryS;
    this.board.add(who.slot, -1);
    this.tally.count(who.slot, 'schwapp');
    events.push({ type: 'spill', who });
  }

  private roll(cherry: Cherry, dt: number, events: KirschEvent[]): void {
    const { slope, drag, bounce, cherryRadius, rootRadius, bowlZ, endZ } = KIRSCH_RULES;
    const keep = Math.max(0, 1 - drag * dt);
    cherry.vx *= keep;
    cherry.vz = cherry.vz * keep - slope * dt;
    const beforeZ = cherry.z;
    cherry.x += cherry.vx * dt;
    cherry.z += cherry.vz * dt;
    if (Math.abs(cherry.x) > this.halfX) {
      cherry.x = Math.sign(cherry.x) * this.halfX;
      cherry.vx *= -bounce;
    }
    for (const root of this.roots) {
      const [dx, dz] = [cherry.x - root.x, cherry.z - root.z];
      const gap = Math.hypot(dx, dz);
      const touch = cherryRadius + rootRadius;
      if (gap >= touch || gap < 1e-6) continue;
      const [nx, nz] = [dx / gap, dz / gap];
      cherry.x = root.x + nx * touch;
      cherry.z = root.z + nz * touch;
      const into = cherry.vx * nx + cherry.vz * nz;
      if (into >= 0) continue;
      cherry.vx -= (1 + bounce) * into * nx;
      cherry.vz -= (1 + bounce) * into * nz;
    }
    if (beforeZ > bowlZ && cherry.z <= bowlZ) {
      const who = this.pickers.find((p) => Math.abs(p.x - cherry.x) <= this.reach(p));
      if (who) {
        this.board.add(who.slot, 1);
        if (cherry.from !== who.slot) this.tally.count(who.slot, 'fremd');
        this.cherries.splice(this.cherries.indexOf(cherry), 1);
        events.push({ type: 'catch', who, cherry });
        return;
      }
    }
    if (cherry.z > endZ) return;
    this.cherries.splice(this.cherries.indexOf(cherry), 1);
    events.push({ type: 'lost', cherry });
  }
}
