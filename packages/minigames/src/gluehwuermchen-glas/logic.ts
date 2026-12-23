/**
 * Logik von Glühwürmchen-Glas (rein, MG-002): Auf einer runden Lichtung treiben Glühwürmchen.
 * Wer hindurchläuft, hat sie im Glas (höchstens acht). Punkte gibt es erst am eigenen Nest, ein
 * volles Glas überproportional. Ab vier Würmchen leuchtet das Glas so hell, dass Motten kommen
 * und je zwei Würmchen herausholen. A schließt den Deckel: Motten prallen ab, man sammelt aber
 * auch nichts.
 */
import {
  MatchRules,
  createWalker,
  distance,
  nearestWithin,
  polar,
  randomInCircle,
  setWalkerStick,
  stepWalker,
  uniqueMax,
  type Bounds,
  type HighlightRule,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const GLAS_RULES = {
  radius: 6.4,
  speed: 4.6,
  capacity: 8,
  /** So nah an der Figur landet ein Würmchen im Glas. */
  catchRadius: 0.75,
  nestRadius: 1.15,
  worms: 9,
  respawnS: 1.6,
  wormSpeed: 0.7,
  /** Ab so vielen Würmchen leuchtet das Glas und lockt Motten. */
  glowFrom: 4,
  moths: 3,
  mothSpeed: 3.5,
  mothBite: 2,
  mothReach: 0.6,
  /** So lange fliegt eine Motte nach einem Biss oder Abpraller davon. */
  mothFleeS: 2.6,
  lidS: 1.3,
  lidCooldownS: 3.2,
  finaleS: 8,
} as const;

const LAWN: Bounds = { kind: 'circle', radius: GLAS_RULES.radius };
const WALK = { speed: GLAS_RULES.speed, dashFactor: 1, dashS: 0, dashCooldownS: 0 };

export interface Collector extends WalkerState {
  readonly slot: Slot;
  readonly nest: { readonly x: number; readonly z: number };
  jar: number;
  lidUntil: number;
  lidReadyAt: number;
}

export interface Worm {
  readonly id: number;
  x: number;
  z: number;
  heading: number;
  /** Eingesammelt: taucht ab dieser Spielzeit neu auf. */
  backAt: number;
  /** Zählt die Auftritte (Bot erkennt ein neues Würmchen). */
  serial: number;
}

export interface Moth {
  readonly id: number;
  x: number;
  z: number;
  heading: number;
  fleeUntil: number;
  target: Slot | null;
}

export type GlasEvent =
  | { readonly type: 'catch' | 'bite' | 'bounce' | 'lid'; readonly who: Collector }
  | { readonly type: 'deliver'; readonly who: Collector; readonly points: number }
  | { readonly type: 'finale' };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'fuhre', min: 6, text: (name, n) => `${name} trägt ${n} auf einmal heim.` },
  { kind: 'top', stat: 'biss', min: 2, text: (name, n) => `Motten naschen ${n}× bei ${name}.` },
  { kind: 'top', stat: 'deckel', min: 2, text: (name, n) => `${name} wehrt ${n} Motten ab.` },
];

/** Punkte für eine Fuhre: 1, 2, 4, 6, 9, 12, 15, 18. */
export function loadPoints(worms: number): number {
  return worms + Math.floor((worms * worms) / 6);
}

export class GlasLogic extends MatchRules<'fuhre' | 'biss' | 'deckel'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly collectors: Collector[];
  readonly worms: Worm[];
  readonly moths: Moth[];

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, GLAS_RULES.finaleS);
    this.collectors = slots.map((slot, index) => {
      const nest = polar(Math.PI * (1.25 + index * 0.5), GLAS_RULES.radius - 0.7);
      return { slot, ...createWalker(nest.x, nest.z), nest, jar: 0, lidUntil: 0, lidReadyAt: 0 };
    });
    this.worms = Array.from({ length: GLAS_RULES.worms }, (_, id) => {
      const at = randomInCircle(() => rng.next(), GLAS_RULES.radius - 2);
      return { id, ...at, heading: rng.next() * Math.PI * 2, backAt: 0, serial: 0 };
    });
    this.moths = Array.from({ length: GLAS_RULES.moths }, (_, id) => {
      const at = polar((id / GLAS_RULES.moths) * Math.PI * 2, GLAS_RULES.radius + 1);
      return { id, ...at, heading: 0, fleeUntil: 0, target: null };
    });
  }

  collector(slot: Slot): Collector | undefined {
    return this.collectors.find((collector) => collector.slot === slot);
  }

  setStick(slot: Slot, x: number, y: number): void {
    const collector = this.collector(slot);
    if (collector) setWalkerStick(collector, x, y);
  }

  lidClosed(collector: Collector): boolean {
    return this.clock.time < collector.lidUntil;
  }

  isOut(worm: Worm): boolean {
    return this.clock.time >= worm.backAt;
  }

  /** A: Deckel zu. */
  closeLid(slot: Slot): GlasEvent | null {
    const who = this.collector(slot);
    const now = this.clock.time;
    if (!who || this.finished || now < who.lidReadyAt) return null;
    who.lidUntil = now + GLAS_RULES.lidS;
    who.lidReadyAt = now + GLAS_RULES.lidCooldownS;
    return { type: 'lid', who };
  }

  step(dt: number): GlasEvent[] {
    if (this.finished) return [];
    const events: GlasEvent[] = [];
    if (this.clock.tick(dt).finaleStarted) events.push({ type: 'finale' });
    const now = this.clock.time;
    for (const worm of this.worms) this.drift(worm, dt);
    for (const who of this.collectors) {
      stepWalker(who, dt, now, WALK, LAWN);
      const open = !this.lidClosed(who) && who.jar < GLAS_RULES.capacity;
      const worm =
        open && nearestWithin(this.worms, who, GLAS_RULES.catchRadius, (w) => this.isOut(w));
      if (worm) {
        this.hideWorm(worm, now);
        who.jar++;
        events.push({ type: 'catch', who });
      }
      if (who.jar > 0 && distance(who, who.nest) <= GLAS_RULES.nestRadius) {
        const points = loadPoints(who.jar);
        this.board.add(who.slot, points);
        this.tally.peak(who.slot, 'fuhre', who.jar);
        who.jar = 0;
        events.push({ type: 'deliver', who, points });
      }
    }
    for (const moth of this.moths) this.flutter(moth, now, dt, events);
    return events;
  }

  private hideWorm(worm: Worm, now: number): void {
    const at = randomInCircle(() => this.rng.next(), GLAS_RULES.radius - 1.6);
    Object.assign(worm, at, { backAt: now + GLAS_RULES.respawnS });
    worm.serial++;
  }

  private drift(worm: Worm, dt: number): void {
    worm.heading += (this.rng.next() - 0.5) * 6 * dt;
    if (Math.hypot(worm.x, worm.z) > GLAS_RULES.radius - 1.4) {
      worm.heading = Math.atan2(-worm.x, -worm.z);
    }
    worm.x += Math.sin(worm.heading) * GLAS_RULES.wormSpeed * dt;
    worm.z += Math.cos(worm.heading) * GLAS_RULES.wormSpeed * dt;
  }

  /** Motten jagen das hellste Glas; sonst (und nach einem Biss) kreisen sie am Rand. */
  private flutter(moth: Moth, now: number, dt: number, events: GlasEvent[]): void {
    const glowing = this.collectors.filter((who) => who.jar >= GLAS_RULES.glowFrom);
    const fleeing = now < moth.fleeUntil;
    // Gleich helle Gläser: die Motte nimmt das nähere.
    const prey = fleeing ? null : uniqueMax(glowing, (who) => who.jar * 10 - distance(who, moth));
    moth.target = prey?.slot ?? null;
    const angle = Math.atan2(moth.z, moth.x) + 0.4;
    const goal = prey ?? polar(angle, GLAS_RULES.radius + 0.8);
    const gap = distance(goal, moth);
    moth.heading = Math.atan2(goal.x - moth.x, goal.z - moth.z);
    const step = Math.min(gap, GLAS_RULES.mothSpeed * dt);
    moth.x += Math.sin(moth.heading) * step;
    moth.z += Math.cos(moth.heading) * step;
    if (!prey || gap > GLAS_RULES.mothReach) return;
    moth.fleeUntil = now + GLAS_RULES.mothFleeS;
    if (this.lidClosed(prey)) {
      this.tally.count(prey.slot, 'deckel');
      events.push({ type: 'bounce', who: prey });
    } else {
      prey.jar -= GLAS_RULES.mothBite;
      this.tally.count(prey.slot, 'biss');
      events.push({ type: 'bite', who: prey });
    }
  }
}
