/**
 * Logik von Gewitterwolke (rein, MG-017): Sonnenstrahlen liegen auf der Wiese, jeder zählt 1. Die
 * Wolke zieht zur Führung (bei Gleichstand zur nächsten Figur vorn), wird dunkel und schlägt ein.
 * Wer im Kreis steht, verliert 3 Punkte und ist aufgeladen: A schickt den Blitz an die nächste
 * Figur in Reichweite und klaut ihr bis zu 3 Punkte.
 */
import {
  MatchRules,
  Spawner,
  createWalker,
  isStunned,
  nearestWithin,
  randomInBounds,
  resolveBumps,
  setWalkerStick,
  stepWalker,
  stunWalker,
  type Bounds,
  type HighlightRule,
  type Point,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const WOLKE_RULES = {
  halfX: 7.4,
  halfZ: 4.8,
  speed: 4.8,
  collectRadius: 0.75,
  maxRays: 9,
  cloudSpeed: 3,
  finaleCloudSpeed: 3.8,
  strikeRadius: 1.5,
  /** Ruhe zwischen zwei Einschlägen und Dunkelwerden vor dem Blitz. */
  huntS: 1.7,
  finaleHuntS: 0.9,
  warnS: 0.85,
  strikePoints: 3,
  stunS: 0.7,
  graceS: 1.2,
  chargeS: 7,
  zapRange: 4.2,
  /** Nach dem Einschlag muss man sich erst berappeln, bevor der Blitz weitergeht. */
  zapPoints: 3,
  finaleS: 9,
} as const;

const RAYS = { firstS: 0.1, everyS: 0.48, finaleEveryS: 0.36, warnS: 0 } as const;
const MEADOW: Bounds = { kind: 'rect', halfX: WOLKE_RULES.halfX, halfZ: WOLKE_RULES.halfZ };
const WALK = { speed: WOLKE_RULES.speed, dashFactor: 1, dashS: 0, dashCooldownS: 0 };
const BUMP = { bodyRadius: 0.42, knockback: 0, stunS: 0 };

export interface Walker extends WalkerState {
  readonly slot: Slot;
  chargedUntil: number;
  safeUntil: number;
}

export interface Ray extends Point {
  readonly id: number;
  readonly bornAt: number;
}

export interface Cloud {
  x: number;
  z: number;
  phase: 'hunt' | 'warn';
  phaseEnd: number;
  /** Laufende Nummer des Einschlags (Bot erkennt einen neuen). */
  serial: number;
  target: Slot | null;
}

export type WolkeEvent =
  | { readonly type: 'ray' | 'warn' | 'finale' }
  | { readonly type: 'collect'; readonly ray: Ray; readonly who: Walker }
  | { readonly type: 'strike'; readonly at: Point; readonly hits: readonly Walker[] }
  | { readonly type: 'zap'; readonly from: Walker; readonly to: Walker };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'weiter', min: 2, text: (name, n) => `${name} verteilt ${n} Blitze.` },
  {
    kind: 'top',
    stat: 'blitz',
    min: 2,
    text: (name, n) => `${name} wird ${n}× vom Blitz gekitzelt.`,
  },
  { kind: 'top', stat: 'strahl', min: 10, text: (name, n) => `${name} fängt ${n} Sonnenstrahlen.` },
];

export class WolkenLogic extends MatchRules<'weiter' | 'blitz' | 'strahl'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly walkers: Walker[];
  readonly rays: Ray[] = [];
  readonly cloud: Cloud = { x: 0, z: 3, phase: 'hunt', phaseEnd: 3, serial: 0, target: null };
  private readonly spawner = new Spawner(RAYS);
  private nextId = 1;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, WOLKE_RULES.finaleS);
    this.walkers = slots.map((slot, index) => {
      const x = ((index + 0.5) / slots.length - 0.5) * 9;
      return { slot, ...createWalker(x, index % 2 ? -1 : -2.4), chargedUntil: 0, safeUntil: 0 };
    });
  }

  walker(slot: Slot): Walker | undefined {
    return this.walkers.find((who) => who.slot === slot);
  }

  isCharged(who: Walker): boolean {
    return this.clock.time < who.chargedUntil;
  }

  setStick(slot: Slot, x: number, y: number): void {
    const who = this.walker(slot);
    if (who) setWalkerStick(who, x, y);
  }

  /** Wen der Blitz von `who` jetzt träfe. */
  zapTarget(who: Walker): Walker | null {
    const now = this.clock.time;
    const open = (other: Walker) => other !== who && now >= other.safeUntil;
    return nearestWithin(this.walkers, who, WOLKE_RULES.zapRange, open);
  }

  zap(slot: Slot): WolkeEvent | null {
    const from = this.walker(slot);
    const now = this.clock.time;
    if (!from || !this.isCharged(from) || isStunned(from, now)) return null;
    const to = this.zapTarget(from);
    if (!to) return null;
    from.chargedUntil = 0;
    const loot = Math.min(WOLKE_RULES.zapPoints, this.board.get(to.slot));
    this.board.add(to.slot, -loot);
    this.board.add(slot, loot);
    this.shock(to, now);
    this.tally.count(slot, 'weiter');
    return { type: 'zap', from, to };
  }

  step(dt: number): WolkeEvent[] {
    if (this.finished) return [];
    const { clock } = this;
    const events: WolkeEvent[] = [];
    if (clock.tick(dt).finaleStarted) events.push({ type: 'finale' });
    const now = clock.time;
    for (let n = this.spawner.poll(now, clock.finale, clock.limitS); n > 0; n--) {
      if (this.rays.length >= WOLKE_RULES.maxRays) continue;
      const at = randomInBounds(() => this.rng.next(), MEADOW, 0.5);
      this.rays.push({ id: this.nextId++, ...at, bornAt: now });
      events.push({ type: 'ray' });
    }
    for (const who of this.walkers) stepWalker(who, dt, now, WALK, MEADOW);
    resolveBumps(this.walkers, now, BUMP, MEADOW);
    for (const ray of [...this.rays]) {
      const up = (who: Walker) => !isStunned(who, now);
      const who = nearestWithin(this.walkers, ray, WOLKE_RULES.collectRadius, up);
      if (!who) continue;
      this.rays.splice(this.rays.indexOf(ray), 1);
      this.board.add(who.slot, 1);
      this.tally.count(who.slot, 'strahl');
      events.push({ type: 'collect', ray, who });
    }
    this.drift(now, dt, events);
    return events;
  }

  private shock(who: Walker, now: number): void {
    stunWalker(who, now, WOLKE_RULES.stunS);
    who.safeUntil = now + WOLKE_RULES.stunS + WOLKE_RULES.graceS;
  }

  /** Wolke zieht zur Führung, wird dunkel (steht dann fast) und schlägt ein. */
  private drift(now: number, dt: number, events: WolkeEvent[]): void {
    const { cloud } = this;
    const { cloudSpeed, finaleCloudSpeed, huntS, finaleHuntS, warnS } = WOLKE_RULES;
    const { finale } = this.clock;
    const target = this.prey();
    cloud.target = target?.slot ?? null;
    if (target) {
      const gap = Math.hypot(target.x - cloud.x, target.z - cloud.z);
      const speed = (finale ? finaleCloudSpeed : cloudSpeed) * (cloud.phase === 'warn' ? 0.35 : 1);
      const move = Math.min(1, (speed * dt) / Math.max(1e-6, gap));
      cloud.x += (target.x - cloud.x) * move;
      cloud.z += (target.z - cloud.z) * move;
    }
    if (now < cloud.phaseEnd) return;
    if (cloud.phase === 'hunt') {
      cloud.phase = 'warn';
      cloud.phaseEnd = now + warnS;
      cloud.serial++;
      events.push({ type: 'warn' });
      return;
    }
    cloud.phase = 'hunt';
    cloud.phaseEnd = now + (finale ? finaleHuntS : huntS);
    const inside = (who: Walker) =>
      now >= who.safeUntil &&
      Math.hypot(who.x - cloud.x, who.z - cloud.z) <= WOLKE_RULES.strikeRadius;
    const hits = this.walkers.filter(inside);
    for (const who of hits) {
      this.board.add(who.slot, -WOLKE_RULES.strikePoints);
      this.shock(who, now);
      who.chargedUntil = now + WOLKE_RULES.stunS + WOLKE_RULES.chargeS;
      this.tally.count(who.slot, 'blitz');
    }
    events.push({ type: 'strike', at: { x: cloud.x, z: cloud.z }, hits });
  }

  /** Führung; teilen sich mehrere den ersten Platz, die nächste davon. */
  private prey(): Walker | undefined {
    const best = Math.max(...this.slots.map((slot) => this.board.get(slot)));
    const { cloud } = this;
    return this.walkers
      .filter((who) => this.board.get(who.slot) === best)
      .sort(
        (a, b) =>
          Math.hypot(a.x - cloud.x, a.z - cloud.z) - Math.hypot(b.x - cloud.x, b.z - cloud.z),
      )[0];
  }
}
