/**
 * Logik von Sternschnuppen (rein, MG-010): Ein Schatten kündigt jeden Einschlag an. Wer
 * darunter steht, wird versengt und ist kurz benommen. Aus dem Einschlag springt ein Funke
 * (aus großen Sternen fünf), der dreimal hüpft und dabei an den Wänden abprallt. Gefangen wird
 * er nur, wenn er landet; mit jedem Hüpfer ist er weniger wert, danach verglüht er.
 */
import {
  HazardField,
  MatchRules,
  Spawner,
  createWalker,
  isStunned,
  nearestWithin,
  randomInBounds,
  resolveBumps,
  setWalkerStick,
  shapeContains,
  stepWalker,
  stunWalker,
  type Bounds,
  type Hazard,
  type HighlightRule,
  type Point,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const STERN_RULES = {
  halfX: 7.2,
  halfZ: 4.4,
  speed: 5.4,
  warnS: 1.3,
  /** Einschlagradius klein/groß; große Sterne werfen mehr Funken. */
  smallRadius: 0.9,
  bigRadius: 1.5,
  bigChance: 0.25,
  bigSparks: 5,
  scorchS: 1,
  /** Punkte beim ersten, zweiten, dritten Aufkommen. */
  points: [3, 2, 1],
  hopM: 2.3,
  hopS: 0.85,
  hopHeight: 1.5,
  catchRadius: 0.95,
  /** Nur nahe am Boden fangbar (Anteil des Hüpfers rund ums Aufkommen). */
  catchHeight: 0.75,
  finaleS: 8,
} as const;

const FALLS = { firstS: 0.4, everyS: 0.95, finaleEveryS: 0.6, warnS: STERN_RULES.warnS } as const;
const ROOF: Bounds = { kind: 'rect', halfX: STERN_RULES.halfX, halfZ: STERN_RULES.halfZ };
const WALK = { speed: STERN_RULES.speed, dashFactor: 1, dashS: 0, dashCooldownS: 0 };
const BUMP = { bodyRadius: 0.42, knockback: 0, stunS: 0 };

export interface Gazer extends WalkerState {
  readonly slot: Slot;
}

export interface Spark {
  readonly id: number;
  /** Aktueller Hüpfer: von, nach, Beginn, Nummer (0–2). */
  from: Point;
  to: Point;
  hopAt: number;
  hop: number;
  /** Richtung der Hüpfer (wird an Wänden gespiegelt). */
  dirX: number;
  dirZ: number;
}

export type SternEvent =
  | { readonly type: 'warn'; readonly star: Hazard }
  | { readonly type: 'impact'; readonly star: Hazard }
  | { readonly type: 'scorch'; readonly who: Gazer }
  | { readonly type: 'hop'; readonly spark: Spark }
  | { readonly type: 'fade'; readonly spark: Spark }
  | { readonly type: 'catch'; readonly spark: Spark; readonly who: Gazer; readonly points: number }
  | { readonly type: 'finale' };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'frisch',
    min: 3,
    text: (name, n) => `${name} fängt ${n} ganz frische Funken.`,
  },
  {
    kind: 'top',
    stat: 'versengt',
    min: 2,
    text: (name, n) => `${name} wird ${n}× versengt. Autsch!`,
  },
  { kind: 'top', stat: 'funken', min: 6, text: (name, n) => `${name} sammelt ${n} Funken.` },
];

export class SternLogic extends MatchRules<'frisch' | 'versengt' | 'funken'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly gazers: Gazer[];
  readonly stars = new HazardField();
  readonly sparks: Spark[] = [];
  private readonly falls = new Spawner(FALLS);
  private nextId = 1;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, STERN_RULES.finaleS);
    this.gazers = slots.map((slot, index) => {
      const x = ((index + 0.5) / slots.length - 0.5) * 9;
      return { slot, ...createWalker(x, index % 2 === 0 ? -1.6 : 1.6) };
    });
  }

  gazer(slot: Slot): Gazer | undefined {
    return this.gazers.find((gazer) => gazer.slot === slot);
  }

  setStick(slot: Slot, x: number, y: number): void {
    const gazer = this.gazer(slot);
    if (gazer) setWalkerStick(gazer, x, y);
  }

  isBig(star: Hazard): boolean {
    return star.kind === 'gross';
  }

  /** Ort und Höhe eines Funkens. */
  sparkAt(spark: Spark): { x: number; y: number; z: number } {
    const p = Math.min(1, (this.clock.time - spark.hopAt) / STERN_RULES.hopS);
    return {
      x: spark.from.x + (spark.to.x - spark.from.x) * p,
      z: spark.from.z + (spark.to.z - spark.from.z) * p,
      y: 4 * STERN_RULES.hopHeight * p * (1 - p),
    };
  }

  step(dt: number): SternEvent[] {
    if (this.finished) return [];
    const { clock } = this;
    const events: SternEvent[] = [];
    if (clock.tick(dt).finaleStarted) events.push({ type: 'finale' });
    const now = clock.time;
    for (let n = this.falls.poll(now, clock.finale, clock.limitS); n > 0; n--) {
      events.push({ type: 'warn', star: this.fall(now) });
    }
    for (const who of this.gazers) stepWalker(who, dt, now, WALK, ROOF);
    resolveBumps(this.gazers, now, BUMP, ROOF);
    for (const change of this.stars.update(now)) {
      if (change.type !== 'active') continue;
      events.push({ type: 'impact', star: change.hazard });
      this.impact(change.hazard, now, events);
    }
    for (const spark of [...this.sparks]) this.hop(spark, now, events);
    return events;
  }

  private fall(now: number): Hazard {
    const big = this.rng.next() < STERN_RULES.bigChance;
    const at = randomInBounds(() => this.rng.next(), ROOF, 0.8);
    const radius = big ? STERN_RULES.bigRadius : STERN_RULES.smallRadius;
    const shape = { kind: 'circle', ...at, radius } as const;
    return this.stars.add(big ? 'gross' : 'klein', shape, now, STERN_RULES.warnS, 0.1);
  }

  private impact(star: Hazard, now: number, events: SternEvent[]): void {
    for (const who of this.gazers) {
      if (!shapeContains(star.shape, who)) continue;
      stunWalker(who, now, STERN_RULES.scorchS);
      this.tally.count(who.slot, 'versengt');
      events.push({ type: 'scorch', who });
    }
    const count = this.isBig(star) ? STERN_RULES.bigSparks : 1;
    const turn = this.rng.next() * Math.PI * 2;
    for (let n = 0; n < count; n++) {
      const angle = turn + (n / count) * Math.PI * 2;
      const from = { x: star.shape.x, z: star.shape.z };
      const spark: Spark = {
        id: this.nextId++,
        from,
        to: from,
        hopAt: now,
        hop: 0,
        dirX: Math.cos(angle),
        dirZ: Math.sin(angle),
      };
      this.aim(spark);
      this.sparks.push(spark);
    }
  }

  /** Landepunkt des nächsten Hüpfers; an der Wand dreht die Richtung um. */
  private aim(spark: Spark): void {
    const { hopM, halfX, halfZ } = STERN_RULES;
    if (Math.abs(spark.from.x + spark.dirX * hopM) > halfX) spark.dirX *= -1;
    if (Math.abs(spark.from.z + spark.dirZ * hopM) > halfZ) spark.dirZ *= -1;
    spark.to = { x: spark.from.x + spark.dirX * hopM, z: spark.from.z + spark.dirZ * hopM };
  }

  private hop(spark: Spark, now: number, events: SternEvent[]): void {
    const { hopS, points, catchRadius, catchHeight } = STERN_RULES;
    const at = this.sparkAt(spark);
    const falling = now - spark.hopAt > hopS / 2;
    if (falling && at.y <= catchHeight) {
      const who = nearestWithin(this.gazers, at, catchRadius, (g) => !isStunned(g, now));
      if (who) {
        const worth = points[spark.hop] ?? 1;
        this.board.add(who.slot, worth);
        this.tally.count(who.slot, 'funken');
        if (spark.hop === 0) this.tally.count(who.slot, 'frisch');
        this.sparks.splice(this.sparks.indexOf(spark), 1);
        events.push({ type: 'catch', spark, who, points: worth });
        return;
      }
    }
    if (now < spark.hopAt + hopS) return;
    spark.hop++;
    if (spark.hop >= points.length) {
      this.sparks.splice(this.sparks.indexOf(spark), 1);
      events.push({ type: 'fade', spark });
      return;
    }
    spark.from = spark.to;
    spark.hopAt = now;
    this.aim(spark);
    events.push({ type: 'hop', spark });
  }
}
