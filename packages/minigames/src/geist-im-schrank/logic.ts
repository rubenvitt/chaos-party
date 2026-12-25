/**
 * Logik von Geist im Schrank (rein, MG-163): Der Geist ist unsichtbar und hinterlässt nur alle
 * paar Augenblicke einen kalten Hauch. Taschenlampen machen ihn sichtbar und brennen ihn weg, sein
 * „Buh“ knipst die Lampen in der Nähe aus und verrät ihn dabei.
 */
import {
  clampToBounds,
  createWalker,
  distance,
  isMoving,
  isStunned,
  polar,
  pushOutOf,
  resolveBumps,
  setWalkerStick,
  SoloRules,
  stunWalker,
  type Bounds,
  type HighlightRule,
  type Point,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const GHOST_RULES = {
  radius: 5.6,
  /** Schränke: Hier taucht der Geist auf, Figuren laufen außen herum. */
  wardrobes: [0.5, 2.6, 4.7].map((angle) => polar(angle, 3.4)),
  wardrobeGap: 1,
  ghost: 3.3,
  seeker: 2.9,
  /** Kalter Hauch: alle … s. */
  puffS: 1.5,
  /** Lichtkegel: Länge und halber Winkel. */
  lampR: 3.6,
  lampHalf: 0.46,
  /** So viel Licht verträgt der Geist gegen eine, zwei, drei Lampen (s). */
  glow: [0.56, 1.32, 1.58],
  fade: 0.35,
  banishS: 2.2,
  caught: [3, 3, 3],
  boo: 1.95,
  booRestS: 2.2,
  /** Nach dem Buh so lange zu sehen. */
  shownS: 0.7,
  frightS: 1.7,
  braveS: 1.5,
  /** Punkte je Erschreckten gegen eine, zwei, drei Personen. */
  scared: [2, 2, 2],
  /** Blitz der Lampe: rundum, dafür danach kurz aus. */
  flashR: 2.7,
  flashRestS: 5,
  flashGlow: 0.35,
  darkS: 0.9,
} as const;

const FIELD: Bounds = { kind: 'circle', radius: GHOST_RULES.radius };

export interface Seeker extends WalkerState {
  readonly slot: Slot;
  safeUntil: number;
  flashReadyAt: number;
  /** Lampe aus bis … (nach dem Blitz). */
  darkUntil: number;
}

export interface Ghost extends WalkerState {
  /** Gesammeltes Licht in s. */
  glow: number;
  /** Lampe, die zuletzt leuchtete. */
  litBy: Slot | null;
  lit: boolean;
  awayUntil: number;
  shownUntil: number;
  booReadyAt: number;
}

export type GhostEvent =
  | { readonly type: 'puff' | 'boo' | 'back'; readonly at: Point }
  | { readonly type: 'scared'; readonly who: Seeker; readonly points: number }
  | { readonly type: 'flash'; readonly who: Seeker; readonly hit: boolean }
  | {
      readonly type: 'caught';
      readonly at: Point;
      readonly who: Seeker;
      readonly points: number;
    };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'erschreckt',
    min: 3,
    text: (name, n) => `${name} erschreckt ${n}× jemanden.`,
  },
  {
    kind: 'top',
    stat: 'vertrieben',
    min: 2,
    text: (name, n) => `${name} vertreibt den Geist ${n}×.`,
  },
  {
    kind: 'top',
    stat: 'schreck',
    min: 3,
    text: (name, n) => `${name} lässt ${n}× die Lampe fallen.`,
  },
];

export class GhostLogic extends SoloRules<'erschreckt' | 'vertrieben' | 'schreck'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly ghost: Ghost;
  readonly seekers: readonly Seeker[];
  /** Letzter kalter Hauch (alle sehen ihn). */
  trail: Point & { readonly at: number };
  /** Ereignisse aus Eingaben; der nächste Schritt gibt sie weiter. */
  private readonly pending: GhostEvent[] = [];
  private nextPuffAt = 0.4;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number, solo?: Slot) {
    super(slots, rng, timeLimitMs, solo);
    const start = { x: 0, z: 1.5 };
    this.ghost = {
      ...createWalker(start.x, start.z),
      ...{ glow: 0, litBy: null, lit: false, awayUntil: 0, shownUntil: 1.2, booReadyAt: 1.5 },
    };
    this.trail = { ...start, at: 0 };
    this.seekers = this.rest.map((slot, index) => {
      const at = polar(-Math.PI / 2 + (index - (this.rest.length - 1) / 2) * 0.7, 4.6);
      return {
        ...createWalker(at.x, at.z, Math.atan2(-at.x, -at.z)),
        ...{ slot, safeUntil: 1.5, flashReadyAt: 0, darkUntil: 0 },
      };
    });
  }

  seeker(slot: Slot): Seeker | undefined {
    return this.seekers.find((entry) => entry.slot === slot);
  }

  get isAway(): boolean {
    return this.clock.time < this.ghost.awayUntil;
  }

  /** Sehen ihn gerade alle? */
  get isVisible(): boolean {
    return !this.isAway && (this.ghost.lit || this.clock.time < this.ghost.shownUntil);
  }

  /** Anteil des Lichts, das er noch verträgt (0 = frisch, 1 = weg). */
  get glowShare(): number {
    return Math.min(1, this.ghost.glow / this.perRival(GHOST_RULES.glow));
  }

  lampOn(who: Seeker): boolean {
    return !isStunned(who, this.clock.time) && this.clock.time >= who.darkUntil;
  }

  private shinesOn(who: Seeker, at: Point): boolean {
    const [dx, dz] = [at.x - who.x, at.z - who.z];
    if (!this.lampOn(who) || Math.hypot(dx, dz) > GHOST_RULES.lampR) return false;
    const off = Math.atan2(dx, dz) - who.heading;
    return Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < GHOST_RULES.lampHalf;
  }

  setStick(slot: Slot, x: number, y: number): null {
    const who = slot === this.solo ? this.ghost : this.seeker(slot);
    if (who) setWalkerStick(who, x, y);
    return null;
  }

  press(slot: Slot): null {
    const who = this.seeker(slot);
    if (who) this.flash(who);
    else if (slot === this.solo) this.boo();
    return null;
  }

  private flash(who: Seeker): void {
    const now = this.clock.time;
    if (!this.lampOn(who) || now < who.flashReadyAt) return;
    who.flashReadyAt = now + GHOST_RULES.flashRestS;
    who.darkUntil = now + GHOST_RULES.darkS;
    const hit = !this.isAway && distance(who, this.ghost) < GHOST_RULES.flashR;
    this.pending.push({ type: 'flash', who, hit });
    if (hit) {
      this.ghost.glow += GHOST_RULES.flashGlow;
      this.ghost.shownUntil = now + GHOST_RULES.shownS;
      this.ghost.litBy = who.slot;
      this.burn(this.pending);
    }
  }

  private boo(): void {
    const now = this.clock.time;
    const { ghost } = this;
    if (this.isAway || now < ghost.booReadyAt) return;
    ghost.booReadyAt = now + GHOST_RULES.booRestS;
    ghost.shownUntil = now + GHOST_RULES.shownS;
    this.pending.push({ type: 'boo', at: { x: ghost.x, z: ghost.z } });
    const points = this.perRival(GHOST_RULES.scared);
    for (const who of this.seekers) {
      if (now < who.safeUntil || distance(who, ghost) > GHOST_RULES.boo) continue;
      stunWalker(who, now, GHOST_RULES.frightS);
      who.safeUntil = who.stunUntil + GHOST_RULES.braveS;
      this.board.add(this.solo, points);
      this.tally.count(this.solo, 'erschreckt');
      this.tally.count(who.slot, 'schreck');
      this.pending.push({ type: 'scared', who, points });
    }
  }

  private burn(events: GhostEvent[]): void {
    const { ghost } = this;
    const who = this.seekers.find(({ slot }) => slot === ghost.litBy);
    if (!who || this.isAway || this.glowShare < 1) return;
    const points = this.perRival(GHOST_RULES.caught);
    this.board.add(who.slot, points);
    this.tally.count(who.slot, 'vertrieben');
    events.push({ type: 'caught', at: { x: ghost.x, z: ghost.z }, who, points });
    ghost.awayUntil = this.clock.time + GHOST_RULES.banishS;
    ghost.lit = false;
    ghost.glow = 0;
  }

  step(dt: number): GhostEvent[] {
    if (this.finished) return [];
    const events = this.pending.splice(0);
    const before = this.clock.time;
    this.clock.tick(dt);
    const now = this.clock.time;
    for (const who of this.seekers) this.walk(who, GHOST_RULES.seeker * dt, now);
    resolveBumps(this.seekers, 0, { bodyRadius: 0.4, knockback: 0, stunS: 0 }, FIELD);
    if (this.isAway) return events;
    if (this.ghost.awayUntil > before) this.reappear(events);
    this.walk(this.ghost, GHOST_RULES.ghost * dt, now);
    this.shine(dt, events);
    // Das Licht kann ihn gerade eben vertrieben haben.
    if (now >= this.nextPuffAt && now >= this.ghost.awayUntil) {
      this.nextPuffAt = now + GHOST_RULES.puffS;
      const { x, z } = this.ghost;
      this.trail = { x, z, at: now };
      events.push({ type: 'puff', at: { x, z } });
    }
    return events;
  }

  private walk(who: WalkerState, reach: number, now: number): void {
    if (isStunned(who, now) || !isMoving(who)) return;
    who.heading = Math.atan2(who.stickX, who.stickY);
    Object.assign(
      who,
      clampToBounds(who.x + who.stickX * reach, who.z + who.stickY * reach, FIELD),
    );
    pushOutOf(who, GHOST_RULES.wardrobes, GHOST_RULES.wardrobeGap);
  }

  private shine(dt: number, events: GhostEvent[]): void {
    const { ghost } = this;
    const lamps = this.seekers.filter((who) => this.shinesOn(who, ghost));
    ghost.lit = lamps.length > 0;
    if (lamps.length === 0) {
      ghost.glow = Math.max(0, ghost.glow - GHOST_RULES.fade * dt);
      return;
    }
    ghost.glow += dt * (1 + (lamps.length - 1) * 0.5);
    const nearest = [...lamps].sort((a, b) => distance(a, ghost) - distance(b, ghost))[0];
    ghost.litBy = nearest?.slot ?? null;
    this.burn(events);
  }

  /** Kommt aus dem Schrank, der am weitesten von allen Lampen weg ist. */
  private reappear(events: GhostEvent[]): void {
    const room = (at: Point) => Math.min(...this.seekers.map((who) => distance(who, at)));
    const [exit = { x: 0, z: 0 }] = [...GHOST_RULES.wardrobes].sort((a, b) => room(b) - room(a));
    const inward = 1 - (GHOST_RULES.wardrobeGap + 0.1) / Math.hypot(exit.x, exit.z);
    this.ghost.x = exit.x * inward;
    this.ghost.z = exit.z * inward;
    this.nextPuffAt = this.clock.time;
    events.push({ type: 'back', at: { x: this.ghost.x, z: this.ghost.z } });
  }
}
