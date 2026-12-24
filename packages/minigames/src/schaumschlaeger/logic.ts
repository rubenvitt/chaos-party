/**
 * Logik von Schaumschläger (rein, MG-056): Kurbeln treibt den Schaum träge nach oben, von selbst
 * sackt er ab. Was über den Rand steigt, kippt in die nächste Schüssel. Die Köchin schöpft in
 * unregelmäßigen, aber angekündigten Abständen bei allen zugleich, dann zählt die Höhe.
 */
import { MatchRules, StickCrank, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const SCHAUM_RULES = {
  /** Schneller (Umdrehungen/s) bringt nichts mehr. */
  maxSpeed: 2.2,
  /** Der Schneebesen läuft träge an und nach (s). */
  inertiaS: 0.55,
  /** Höhe je Umdrehung und Absacken je Sekunde (fest plus Anteil der Höhe). */
  risePerTurn: 15,
  sink: 3,
  sinkShare: 0.07,
  tipAt: 100,
  /** Beim Kippen: so viel landet nebenan, so viel bleibt. */
  spill: 22,
  keep: 0,
  /** Nach dem Kippen klebt der Besen so lange (s). */
  stuckS: 1.4,
  /** Abstand der Köchin (s, von bis) und wie früh sie klingelt. */
  visitS: [4, 6.6],
  noticeS: 2,
  /** Volle Schüssel (100) = so viele Punkte, im Quadrat: Halbvoll ist nur ein Viertel wert. */
  fullPoints: 20,
  highFrom: 85,
  highBonus: 6,
  /** Rest in der Schüssel nach dem Schöpfen. */
  leftover: 0.12,
} as const;

export interface Bowl {
  readonly slot: Slot;
  readonly crank: StickCrank;
  /** Drehzahl des Schneebesens (träge). */
  whisk: number;
  height: number;
  tippedAt: number;
}

export interface SchaumEvent {
  readonly type: 'notice' | 'scoop' | 'tip';
  readonly slot?: Slot;
  readonly points?: number;
  /** Schüssel, in die gekippt wurde. */
  readonly into?: Slot;
}

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'geschenk', min: 2, text: (name, n) => `${name} kippt ${n}× nach nebenan.` },
  { kind: 'top', stat: 'hoch', min: 3, text: (name, n) => `${name} schlägt ${n}× richtig hoch.` },
];

export class SchaumLogic extends MatchRules<'geschenk' | 'hoch'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly bowls: Bowl[];
  /** Wann die Köchin das nächste Mal schöpft. */
  visitAt = 0;
  visits = 0;
  /** Der letzte Besuch zählt doppelt. */
  last = false;
  private rung = false;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.bowls = slots.map((slot) => {
      return { slot, crank: new StickCrank(), whisk: 0, height: 0, tippedAt: -9 };
    });
    this.planVisit();
  }

  bowl(slot: Slot): Bowl | undefined {
    return this.bowls.find((bowl) => bowl.slot === slot);
  }

  turn(slot: Slot, x: number, y: number): null {
    if (!this.finished) this.bowl(slot)?.crank.move(x, y);
    return null;
  }

  step(dt: number): SchaumEvent[] {
    if (this.finished) return [];
    const events: SchaumEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    for (const bowl of this.bowls) this.whip(bowl, dt);
    // Kippen kann die nächste Schüssel mitreißen; je Schritt kippt jede höchstens einmal.
    for (const [index, bowl] of this.bowls.entries()) {
      if (bowl.height < SCHAUM_RULES.tipAt) continue;
      const next = this.bowls[(index + 1) % this.bowls.length];
      if (next) events.push(this.tip(bowl, next));
    }
    if (!this.rung && now >= this.visitAt - SCHAUM_RULES.noticeS) {
      this.rung = true;
      events.push({ type: 'notice' });
    }
    if (now >= this.visitAt) {
      for (const bowl of this.bowls) events.push(this.scoop(bowl));
      this.planVisit();
    }
    return events;
  }

  private whip(bowl: Bowl, dt: number): void {
    const R = SCHAUM_RULES;
    bowl.crank.step(dt);
    const stuck = this.clock.time < bowl.tippedAt + R.stuckS;
    const wanted = stuck ? 0 : Math.min(R.maxSpeed, Math.abs(bowl.crank.speed));
    bowl.whisk += (wanted - bowl.whisk) * Math.min(1, dt / R.inertiaS);
    const sinking = R.sink + bowl.height * R.sinkShare;
    bowl.height = Math.max(0, bowl.height + (bowl.whisk * R.risePerTurn - sinking) * dt);
  }

  private tip(bowl: Bowl, next: Bowl): SchaumEvent {
    bowl.height = SCHAUM_RULES.keep;
    bowl.whisk = 0;
    bowl.tippedAt = this.clock.time;
    next.height += SCHAUM_RULES.spill;
    this.tally.count(bowl.slot, 'geschenk');
    return { type: 'tip', slot: bowl.slot, into: next.slot };
  }

  private scoop(bowl: Bowl): SchaumEvent {
    const R = SCHAUM_RULES;
    const high = bowl.height >= R.highFrom;
    const once = Math.floor((bowl.height / R.tipAt) ** 2 * R.fullPoints) + (high ? R.highBonus : 0);
    const points = this.last ? once * 2 : once;
    if (high) this.tally.count(bowl.slot, 'hoch');
    this.board.add(bowl.slot, points);
    bowl.height *= R.leftover;
    return { type: 'scoop', slot: bowl.slot, points };
  }

  private planVisit(): void {
    const { visitS } = SCHAUM_RULES;
    const { time, limitS } = this.clock;
    if (time >= limitS - 0.1) {
      this.visitAt = Infinity;
      return;
    }
    const wait = visitS[0] + this.rng.next() * (visitS[1] - visitS[0]);
    this.visits++;
    this.rung = false;
    // Der letzte Besuch fällt genau aufs Ende, damit niemand umsonst schlägt.
    this.last = time + wait + visitS[0] > limitS;
    this.visitAt = this.last ? limitS - 0.05 : time + wait;
  }
}
