/**
 * Logik von Spieluhr-Tanzfläche (rein, MG-026): Die Scheibe trägt alle im Kreis, das Rampenlicht
 * bleibt stehen. Phasen: Musik spielt → sie stockt (Ankündigung) → die Scheibe ruckt zurück und
 * wirft jeden nach außen, je weiter draußen, desto stärker. In der Mitte an der Ballerina ist es
 * sicher.
 */
import {
  MatchRules,
  bouncePucks,
  comeBack,
  createShover,
  fallOut,
  isDashing,
  isOut,
  isSafe,
  isStunned,
  polar,
  returners,
  setWalkerStick,
  shove,
  stepShover,
  tryDash,
  type HighlightRule,
  type Point,
  type Shover,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const UHR_RULES = {
  radius: 4.8,
  /** Ballerina in der Mitte: So nah kommt man heran. */
  hub: 0.75,
  speed: 4,
  friction: 3.2,
  /** Drehung beim Spielen (rad/s), Rückwärtsruck und seine Dauer. */
  spin: 0.75,
  finaleSpin: 1.05,
  jerkSpin: -4.2,
  jerkS: 0.35,
  playS: [3.4, 5.6],
  finalePlayS: [2, 3],
  warnS: 1,
  /** Schleudern: Tempo nach außen = `base + perMeter × Abstand`. */
  fling: { base: 0.5, perMeter: 2.7 },
  dash: { dashFactor: 2.5, dashS: 0.2, dashCooldownS: 0.9 },
  ram: 6.6,
  reach: 1.15,
  bodyRadius: 0.45,
  lightRadius: 1.5,
  lightAt: 2.9,
  lightEveryS: 5,
  payS: 0.5,
  outPoints: 3,
  fallPoints: 3,
  creditS: 1.6,
  outS: 1.7,
  graceS: 1.2,
  finaleS: 9,
} as const;

const DASH = { speed: UHR_RULES.speed, ...UHR_RULES.dash };

export type Dancer = Shover & {
  /** Dieser Rempler hat schon getroffen. */
  spent: boolean;
};

export type UhrEvent =
  | { readonly type: 'finale' | 'stall' | 'jerk' | 'play' | 'light' }
  | { readonly type: 'dash' | 'pay' | 'fall' | 'back'; readonly who: Dancer }
  | { readonly type: 'ram'; readonly by: Dancer; readonly who: Dancer };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'raus', min: 2, text: (name, n) => `${name} rempelt ${n} von der Scheibe.` },
  { kind: 'top', stat: 'licht', min: 8, text: (name) => `${name} ist der Star im Rampenlicht.` },
  { kind: 'top', stat: 'flug', min: 2, text: (name, n) => `${name} fliegt ${n}× von der Uhr.` },
];

export class UhrLogic extends MatchRules<'raus' | 'licht' | 'flug'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly dancers: Dancer[];
  phase: 'play' | 'stall' | 'jerk' = 'play';
  phaseEnd = 4;
  /** Drehwinkel der Scheibe und laufende Nummer des Stockens. */
  angle = 0;
  stalls = 0;
  light: Point;
  private lightAngle: number;
  private lightUntil: number = UHR_RULES.lightEveryS;
  private payAt: number = UHR_RULES.payS;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, UHR_RULES.finaleS);
    this.dancers = slots.map((slot, index) => {
      const { x, z } = polar(((index + 0.5) / slots.length) * Math.PI * 2, 2);
      return { ...createShover(slot, x, z, Math.atan2(-x, -z)), spent: true };
    });
    this.lightAngle = rng.next() * Math.PI * 2;
    this.light = polar(this.lightAngle, UHR_RULES.lightAt);
  }

  dancer(slot: Slot): Dancer | undefined {
    return this.dancers.find((who) => who.slot === slot);
  }

  /** Drehgeschwindigkeit der Scheibe jetzt (rad/s). */
  get spin(): number {
    const { spin, finaleSpin, jerkSpin, warnS } = UHR_RULES;
    const base = this.clock.finale ? finaleSpin : spin;
    if (this.phase === 'jerk') return jerkSpin;
    const left = Math.max(0, this.phaseEnd - this.clock.time) / warnS;
    return this.phase === 'stall' ? base * left : base;
  }

  /** Wem das Rampenlicht gerade gehört. */
  get star(): Dancer | null {
    let best: Dancer | null = null;
    let bestGap: number = UHR_RULES.lightRadius;
    for (const who of this.dancers) {
      const gap = Math.hypot(who.x - this.light.x, who.z - this.light.z);
      if (gap >= bestGap || isOut(who)) continue;
      [best, bestGap] = [who, gap];
    }
    return best;
  }

  setStick(slot: Slot, x: number, y: number): void {
    const who = this.dancer(slot);
    if (who) setWalkerStick(who, x, y);
  }

  dash(slot: Slot): UhrEvent | null {
    const who = this.dancer(slot);
    const now = this.clock.time;
    if (!who || isOut(who) || !tryDash(who, now, DASH)) return null;
    who.spent = false;
    return { type: 'dash', who };
  }

  step(dt: number): UhrEvent[] {
    if (this.finished) return [];
    const events: UhrEvent[] = [];
    if (this.clock.tick(dt).finaleStarted) events.push({ type: 'finale' });
    const now = this.clock.time;
    if (now >= this.phaseEnd) this.advance(now, events);
    this.angle += this.spin * dt;
    for (const who of this.dancers) this.move(who, now, dt);
    const crew = this.dancers.filter((who) => !isOut(who));
    for (const who of crew) this.bump(who, crew, now, events);
    bouncePucks(crew, UHR_RULES.bodyRadius * 2, 0.2);
    for (const who of crew) {
      if (Math.hypot(who.x, who.z) > UHR_RULES.radius + 0.1) this.drop(who, now, events);
    }
    for (const who of returners(this.dancers, now)) {
      comeBack(who, polar(this.lightAngle + Math.PI, 1.4), now, UHR_RULES.graceS);
      events.push({ type: 'back', who });
    }
    this.shine(now, events);
    return events;
  }

  private advance(now: number, events: UhrEvent[]): void {
    const { warnS, jerkS, playS, finalePlayS, fling } = UHR_RULES;
    if (this.phase === 'play') {
      if (!this.clock.fitsBeforeEnd(warnS + jerkS + 0.4)) return;
      this.phase = 'stall';
      this.phaseEnd = now + warnS;
      this.stalls++;
      events.push({ type: 'stall' });
    } else if (this.phase === 'stall') {
      this.phase = 'jerk';
      this.phaseEnd = now + jerkS;
      for (const who of this.dancers) {
        if (isOut(who) || isSafe(who, now)) continue;
        const r = Math.hypot(who.x, who.z);
        shove(who, who.x, who.z, fling.base + fling.perMeter * (r - UHR_RULES.hub), null, now);
      }
      events.push({ type: 'jerk' });
    } else {
      const [min, max] = this.clock.finale ? finalePlayS : playS;
      this.phase = 'play';
      this.phaseEnd = now + min + this.rng.next() * (max - min);
      events.push({ type: 'play' });
    }
  }

  private move(who: Dancer, now: number, dt: number): void {
    if (isOut(who)) return;
    const turn = this.spin * dt;
    // Drehung wie ein Babylon-Knoten um y: +Winkel dreht +z nach +x.
    const [x, z] = [who.x, who.z];
    who.x = x * Math.cos(turn) + z * Math.sin(turn);
    who.z = z * Math.cos(turn) - x * Math.sin(turn);
    if (isDashing(who, now)) {
      const pace = DASH.speed * DASH.dashFactor * dt;
      who.x += Math.sin(who.heading) * pace;
      who.z += Math.cos(who.heading) * pace;
    } else stepShover(who, dt, now, UHR_RULES);
    const r = Math.hypot(who.x, who.z);
    if (r >= UHR_RULES.hub + 0.3) return;
    const out = (UHR_RULES.hub + 0.3) / Math.max(r, 0.01);
    who.x = who.x * out + (r < 0.01 ? UHR_RULES.hub : 0);
    who.z *= out;
  }

  private bump(who: Dancer, crew: readonly Dancer[], now: number, events: UhrEvent[]): void {
    if (who.spent || !isDashing(who, now)) return;
    const dir = { x: Math.sin(who.heading), z: Math.cos(who.heading) };
    for (const other of crew) {
      const [dx, dz] = [other.x - who.x, other.z - who.z];
      const gap = Math.hypot(dx, dz);
      if (other === who || gap > UHR_RULES.reach || isSafe(other, now)) continue;
      if (dx * dir.x + dz * dir.z < 0.3 * gap) continue;
      who.spent = true;
      who.dashUntil = now;
      shove(other, dir.x + dx, dir.z + dz, UHR_RULES.ram, who.slot, now);
      events.push({ type: 'ram', by: who, who: other });
      return;
    }
  }

  private drop(who: Dancer, now: number, events: UhrEvent[]): void {
    const by = fallOut(who, now, UHR_RULES.outS, UHR_RULES.creditS);
    this.board.add(who.slot, -UHR_RULES.fallPoints);
    this.tally.count(who.slot, 'flug');
    if (by !== null) {
      this.board.add(by, UHR_RULES.outPoints);
      this.tally.count(by, 'raus');
    }
    events.push({ type: 'fall', who });
  }

  /** Rampenlicht: zahlt in festem Takt und springt alle paar Sekunden weiter. */
  private shine(now: number, events: UhrEvent[]): void {
    if (now >= this.payAt) {
      this.payAt += UHR_RULES.payS;
      const { star } = this;
      if (star && !isStunned(star, now)) {
        this.board.add(star.slot, 1);
        this.tally.count(star.slot, 'licht');
        events.push({ type: 'pay', who: star });
      }
    }
    if (now < this.lightUntil) return;
    this.lightUntil = now + UHR_RULES.lightEveryS;
    this.lightAngle += Math.PI * (0.6 + this.rng.next() * 0.8);
    this.light = polar(this.lightAngle, UHR_RULES.lightAt);
    events.push({ type: 'light' });
  }
}
