/**
 * Logik von Pfannkuchen-Wende (rein, MG-015): Die Pfanne kippt, alles rutscht. Dann holt sie aus
 * (angekündigt) und wendet – oder täuscht nur an. Wer beim Wenden in der Luft und über dem
 * Pfannkuchen ist, landet oben (Punkte nach Genauigkeit des Absprungs); wer noch steht, liegt
 * darunter. Neben dem Pfannkuchen brennen die Füße.
 */
import {
  MatchRules,
  NO_HOP,
  clampToRadius,
  createWalker,
  isHopping,
  isMoving,
  isStunned,
  polar,
  setWalkerStick,
  stunWalker,
  tryHop,
  type HighlightRule,
  type HopState,
  type Point,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const PFANNE_RULES = {
  panRadius: 5.6,
  cakeRadius: 2.7,
  finaleCakeRadius: 2.1,
  speed: 4,
  /** Kippen: so schnell rutscht alles, solange die Pfanne schief steht. */
  slide: 2.1,
  restS: [1.6, 2.8],
  finaleRestS: [0.9, 1.5],
  /** Ausholen bis zum Wenden. */
  windupS: 0.8,
  feintChance: 0.28,
  hop: { airS: 0.7, restS: 0.4 },
  hopHeight: 1.9,
  /** Abstand Absprung–Wenden (s) → Punkte; weiter weg, aber noch in der Luft: `rough`. */
  perfect: { s: 0.09, points: 4 },
  good: { s: 0.22, points: 3 },
  rough: 2,
  /** So spät darf der Absprung noch kommen. */
  lateS: 0.16,
  squashS: 1.4,
  squashPoints: 2,
  hotEveryS: 0.7,
  /** Nach dem Wenden bleibt Zeit, zum neuen Platz des Pfannkuchens zu laufen. */
  hotGraceS: 1.6,
  finaleS: 10,
} as const;

export interface Cook extends WalkerState, HopState {
  readonly slot: Slot;
  /** Ab dann brennen die Füße wieder (verschiebt sich mit jedem Autsch). */
  hotAt: number;
}

export type PfannePhase = 'tilt' | 'windup';

export type PfanneEvent =
  | { readonly type: 'windup' | 'feint' | 'finale' | 'hop' }
  | { readonly type: 'flip'; readonly from: Point }
  | { readonly type: 'landed'; readonly who: Cook; readonly points: number }
  | { readonly type: 'squashed' | 'hot'; readonly who: Cook };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'perfekt', min: 2, text: (name, n) => `${name} wendet ${n}× perfekt mit.` },
  { kind: 'top', stat: 'platt', min: 2, text: (name, n) => `${name} liegt ${n}× drunter. Platt!` },
  { kind: 'top', stat: 'heiss', min: 3, text: (name) => `${name} hat ganz heiße Füße.` },
];

export class PfannenLogic extends MatchRules<'perfekt' | 'platt' | 'heiss'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly cooks: Cook[];
  /** Mitte des Pfannkuchens und wie oft er schon gewendet wurde (Bräunung). */
  cake: { x: number; z: number } = { x: 0, z: 0 };
  flips = 0;
  phase: PfannePhase = 'tilt';
  /** Wann die laufende Phase endet; beim Ausholen ist das der Moment des Wendens. */
  phaseEnd = 2;
  /** Kipprichtung (Einheitsvektor) der Pfanne. */
  tilt: Point = { x: 1, z: 0 };
  private feint = false;
  private lastFeint = true;
  /** Wer nach dem Wenden noch nachspringen darf. */
  private readonly late = new Map<Slot, number>();

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, PFANNE_RULES.finaleS);
    this.cooks = slots.map((slot, index) => {
      const at = polar(((index + 0.5) / slots.length) * Math.PI * 2, 1.4);
      return { slot, ...createWalker(at.x, at.z), ...NO_HOP, hotAt: PFANNE_RULES.hotGraceS };
    });
    this.tilt = polar(rng.next() * Math.PI * 2, 1);
  }

  get cakeRadius(): number {
    return this.clock.finale ? PFANNE_RULES.finaleCakeRadius : PFANNE_RULES.cakeRadius;
  }

  cook(slot: Slot): Cook | undefined {
    return this.cooks.find((who) => who.slot === slot);
  }

  onCake(at: Point, margin = 0): boolean {
    return Math.hypot(at.x - this.cake.x, at.z - this.cake.z) <= this.cakeRadius + margin;
  }

  setStick(slot: Slot, x: number, y: number): void {
    const who = this.cook(slot);
    if (who) setWalkerStick(who, x, y);
  }

  hop(slot: Slot): PfanneEvent | null {
    const who = this.cook(slot);
    const now = this.clock.time;
    if (!who || isStunned(who, now) || !tryHop(who, now, PFANNE_RULES.hop)) return null;
    return { type: 'hop' };
  }

  step(dt: number): PfanneEvent[] {
    if (this.finished) return [];
    const { clock } = this;
    const events: PfanneEvent[] = [];
    if (clock.tick(dt).finaleStarted) events.push({ type: 'finale' });
    const now = clock.time;
    if (now >= this.phaseEnd) this.advance(now, events);
    for (const who of this.cooks) {
      this.move(who, now, dt);
      this.judgeLate(who, now, events);
      this.burn(who, now, events);
    }
    return events;
  }

  private advance(now: number, events: PfanneEvent[]): void {
    const { rng, clock } = this;
    const { windupS, feintChance, restS, finaleRestS } = PFANNE_RULES;
    if (this.phase === 'tilt') {
      if (!clock.fitsBeforeEnd(windupS + 0.3)) return;
      this.phase = 'windup';
      this.phaseEnd = now + windupS;
      // Nie zwei Finten hintereinander.
      this.feint = !this.lastFeint && rng.next() < feintChance;
      this.lastFeint = this.feint;
      events.push({ type: 'windup' });
      return;
    }
    if (this.feint) events.push({ type: 'feint' });
    else this.flip(now, events);
    const [min, max] = clock.finale ? finaleRestS : restS;
    this.phase = 'tilt';
    this.phaseEnd = now + min + rng.next() * (max - min);
    this.tilt = polar(rng.next() * Math.PI * 2, 1);
  }

  private flip(now: number, events: PfanneEvent[]): void {
    const from = this.cake;
    const next = polar(this.rng.next() * Math.PI * 2, 0.8 + this.rng.next() * 1.6);
    this.flips++;
    this.late.clear();
    for (const who of this.cooks) {
      if (!this.onCake(who, 0.3)) continue;
      if (isHopping(who, now)) this.land(who, now - who.hopAt, now, events);
      else if (!isStunned(who, now)) this.late.set(who.slot, now + PFANNE_RULES.lateS);
      // Wer mitfliegt, landet an derselben Stelle des Pfannkuchens.
      who.x += next.x - from.x;
      who.z += next.z - from.z;
    }
    this.cake = next;
    for (const who of this.cooks) who.hotAt = Math.max(who.hotAt, now + PFANNE_RULES.hotGraceS);
    events.push({ type: 'flip', from });
  }

  /** Knapp zu spät gesprungen zählt noch, sonst liegt man unter dem Pfannkuchen. */
  private judgeLate(who: Cook, now: number, events: PfanneEvent[]): void {
    const until = this.late.get(who.slot);
    if (until === undefined) return;
    if (isHopping(who, now)) {
      this.late.delete(who.slot);
      this.land(who, PFANNE_RULES.lateS - (until - who.hopAt), now, events);
    } else if (now >= until) {
      this.late.delete(who.slot);
      stunWalker(who, now, PFANNE_RULES.squashS);
      this.board.add(who.slot, -PFANNE_RULES.squashPoints);
      this.tally.count(who.slot, 'platt');
      events.push({ type: 'squashed', who });
    }
  }

  private land(who: Cook, offS: number, now: number, events: PfanneEvent[]): void {
    const { perfect, good, rough, hop } = PFANNE_RULES;
    const points = offS <= perfect.s ? perfect.points : offS <= good.s ? good.points : rough;
    // Der Pfannkuchen trägt einen hoch: Landung mit ihm zusammen.
    who.hopUntil = now + hop.airS * 0.7;
    who.hopReadyAt = who.hopUntil + hop.restS;
    this.board.add(who.slot, points);
    if (points === perfect.points) this.tally.count(who.slot, 'perfekt');
    events.push({ type: 'landed', who, points });
  }

  private move(who: Cook, now: number, dt: number): void {
    const { speed, slide, panRadius } = PFANNE_RULES;
    if (isStunned(who, now)) return;
    const air = isHopping(who, now);
    const drift = this.phase === 'tilt' && !air ? slide : 0;
    const pace = air ? speed * 0.3 : speed;
    const x = who.x + (who.stickX * pace + this.tilt.x * drift) * dt;
    const z = who.z + (who.stickY * pace + this.tilt.z * drift) * dt;
    Object.assign(who, clampToRadius(x, z, panRadius));
    if (isMoving(who)) who.heading = Math.atan2(who.stickX, who.stickY);
  }

  private burn(who: Cook, now: number, events: PfanneEvent[]): void {
    if (this.onCake(who, 0.1) || isStunned(who, now)) {
      who.hotAt = Math.max(who.hotAt, now + 0.25);
      return;
    }
    if (now < who.hotAt || isHopping(who, now)) return;
    who.hotAt = now + PFANNE_RULES.hotEveryS;
    this.board.add(who.slot, -1);
    this.tally.count(who.slot, 'heiss');
    events.push({ type: 'hot', who });
  }
}
