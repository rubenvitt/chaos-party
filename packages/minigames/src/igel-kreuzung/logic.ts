/**
 * Logik von Igel-Kreuzung (rein, MG-014): Igel rollen auf fünf Wegen quer über das Feld. Zu Fuß
 * piekst jeder Igel. Eingerollt (A) kullert man unverwundbar und ungesteuert geradeaus, prallt am
 * Rand ab und stößt Igeln den Apfel ab: der erste je Rolle zählt 1, der zweite 2, der dritte 3.
 * Danach ist man kurz schwindelig und sofort wieder verwundbar.
 */
import {
  MatchRules,
  createWalker,
  isStunned,
  resolveBumps,
  setWalkerStick,
  stepWalker,
  stunWalker,
  type Bounds,
  type HighlightRule,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const IGEL_RULES = {
  halfX: 7.2,
  halfZ: 4.4,
  /** Mitte der Wege (z); die Richtung wechselt von Weg zu Weg. */
  lanes: [-3.5, -1.75, 0, 1.75, 3.5],
  /** Igel kommen außerhalb des Felds ins Bild und verschwinden dort. */
  spawnX: 9.6,
  speeds: [2.6, 3.4, 4.4],
  finaleFactor: 1.3,
  gapS: [1.1, 2.4],
  appleChance: 0.75,
  hedgehogRadius: 0.5,
  bodyRadius: 0.4,
  /** Eingerollt ist man rund und trifft weiter. */
  ballRadius: 0.6,
  speed: 4.2,
  rollSpeed: 7.5,
  rollS: 0.95,
  dizzyS: 0.35,
  rollRestS: 0.9,
  prickPoints: 1,
  prickS: 0.8,
  graceS: 1.6,
  finaleS: 8,
} as const;

const FIELD: Bounds = { kind: 'rect', halfX: IGEL_RULES.halfX, halfZ: IGEL_RULES.halfZ };
const WALK = { speed: IGEL_RULES.speed, dashFactor: 1, dashS: 0, dashCooldownS: 0 };
const BUMP = { bodyRadius: IGEL_RULES.bodyRadius, knockback: 0, stunS: 0 };

export interface Tumbler extends WalkerState {
  readonly slot: Slot;
  rollUntil: number;
  rollReadyAt: number;
  /** Äpfel in dieser Rolle. */
  streak: number;
  safeUntil: number;
}

export interface Hedgehog {
  readonly id: number;
  readonly z: number;
  readonly dir: 1 | -1;
  readonly speed: number;
  readonly bornAt: number;
  x: number;
  apple: boolean;
}

export type IgelEvent =
  | { readonly type: 'spawn' | 'gone'; readonly hedgehog: Hedgehog }
  | { readonly type: 'apple'; readonly who: Tumbler; readonly points: number }
  | { readonly type: 'prick'; readonly who: Tumbler }
  | { readonly type: 'roll' | 'finale' };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'serie',
    min: 2,
    text: (name, n) => `${name} erwischt ${n} in einer Rolle!`,
  },
  { kind: 'top', stat: 'piekser', min: 3, text: (name, n) => `${name} wird ${n}× gepiekst. Aua!` },
  { kind: 'top', stat: 'aepfel', min: 5, text: (name, n) => `${name} stibitzt ${n} Äpfel.` },
];

export class IgelLogic extends MatchRules<'serie' | 'piekser' | 'aepfel'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly tumblers: Tumbler[];
  readonly hedgehogs: Hedgehog[] = [];
  private readonly nextAt: number[];
  private readonly turn: 1 | -1;
  private nextId = 1;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, IGEL_RULES.finaleS);
    this.turn = rng.next() < 0.5 ? 1 : -1;
    this.nextAt = IGEL_RULES.lanes.map(() => rng.next() * 1.4);
    this.tumblers = slots.map((slot, index) => {
      const x = ((index + 0.5) / slots.length - 0.5) * 9;
      const roll = { rollUntil: 0, rollReadyAt: 0, streak: 0, safeUntil: 2 };
      return { slot, ...createWalker(x, index % 2 ? 0.87 : -0.87), ...roll };
    });
  }

  tumbler(slot: Slot): Tumbler | undefined {
    return this.tumblers.find((who) => who.slot === slot);
  }

  isRolling(who: Tumbler): boolean {
    return this.clock.time < who.rollUntil;
  }

  setStick(slot: Slot, x: number, y: number): void {
    const who = this.tumbler(slot);
    if (who) setWalkerStick(who, x, y);
  }

  /** Einrollen in Stick- bzw. Blickrichtung. */
  roll(slot: Slot): IgelEvent | null {
    const who = this.tumbler(slot);
    const now = this.clock.time;
    if (!who || isStunned(who, now) || now < who.rollReadyAt) return null;
    const { rollS, dizzyS, rollRestS } = IGEL_RULES;
    if (Math.hypot(who.stickX, who.stickY) > 0.2) {
      who.heading = Math.atan2(who.stickX, who.stickY);
    }
    who.rollUntil = now + rollS;
    who.rollReadyAt = now + rollS + dizzyS + rollRestS;
    who.streak = 0;
    return { type: 'roll' };
  }

  step(dt: number): IgelEvent[] {
    if (this.finished) return [];
    const { clock } = this;
    const events: IgelEvent[] = [];
    if (clock.tick(dt).finaleStarted) events.push({ type: 'finale' });
    const now = clock.time;
    this.spawn(now, events);
    for (const hedgehog of [...this.hedgehogs]) {
      hedgehog.x += hedgehog.dir * hedgehog.speed * dt;
      if (hedgehog.x * hedgehog.dir <= IGEL_RULES.spawnX) continue;
      this.hedgehogs.splice(this.hedgehogs.indexOf(hedgehog), 1);
      events.push({ type: 'gone', hedgehog });
    }
    for (const who of this.tumblers) this.move(who, now, dt);
    resolveBumps(
      this.tumblers.filter((who) => !this.isRolling(who)),
      now,
      BUMP,
      FIELD,
    );
    for (const who of this.tumblers) this.meet(who, now, events);
    return events;
  }

  private spawn(now: number, events: IgelEvent[]): void {
    const { rng } = this;
    const { lanes, speeds, gapS, spawnX, appleChance, finaleFactor } = IGEL_RULES;
    for (const [lane, z] of lanes.entries()) {
      if (now < (this.nextAt[lane] ?? 0)) continue;
      const dir = (lane % 2 === 0 ? this.turn : -this.turn) as 1 | -1;
      const pace = speeds[Math.floor(rng.next() * speeds.length)] ?? 3;
      const speed = pace * (this.clock.finale ? finaleFactor : 1);
      const hedgehog = { z, dir, speed, bornAt: now, x: -dir * spawnX, id: this.nextId++ };
      const born: Hedgehog = { ...hedgehog, apple: rng.next() < appleChance };
      this.hedgehogs.push(born);
      events.push({ type: 'spawn', hedgehog: born });
      this.nextAt[lane] = now + gapS[0] + rng.next() * (gapS[1] - gapS[0]);
    }
  }

  private move(who: Tumbler, now: number, dt: number): void {
    if (!this.isRolling(who)) {
      // Nach der Rolle kurz schwindelig: steht, ist aber wieder verwundbar.
      if (now >= who.rollUntil + IGEL_RULES.dizzyS || who.rollUntil === 0) {
        stepWalker(who, dt, now, WALK, FIELD);
      }
      return;
    }
    const { rollSpeed, halfX, halfZ } = IGEL_RULES;
    let [dx, dz] = [Math.sin(who.heading), Math.cos(who.heading)];
    if (Math.abs(who.x + dx * rollSpeed * dt) > halfX) dx = -dx;
    if (Math.abs(who.z + dz * rollSpeed * dt) > halfZ) dz = -dz;
    who.heading = Math.atan2(dx, dz);
    who.x += dx * rollSpeed * dt;
    who.z += dz * rollSpeed * dt;
  }

  private meet(who: Tumbler, now: number, events: IgelEvent[]): void {
    const { hedgehogRadius, bodyRadius, ballRadius, prickPoints, prickS, graceS } = IGEL_RULES;
    const rolling = this.isRolling(who);
    const reach = hedgehogRadius + (rolling ? ballRadius : bodyRadius * 0.8);
    for (const hedgehog of this.hedgehogs) {
      if (Math.hypot(hedgehog.x - who.x, hedgehog.z - who.z) >= reach) continue;
      if (rolling) {
        if (!hedgehog.apple) continue;
        hedgehog.apple = false;
        who.streak++;
        this.board.add(who.slot, who.streak);
        this.tally.count(who.slot, 'aepfel');
        this.tally.peak(who.slot, 'serie', who.streak);
        events.push({ type: 'apple', who, points: who.streak });
      } else if (now >= who.safeUntil) {
        who.safeUntil = now + graceS;
        stunWalker(who, now, prickS);
        this.board.add(who.slot, -prickPoints);
        this.tally.count(who.slot, 'piekser');
        events.push({ type: 'prick', who });
      }
    }
  }
}
