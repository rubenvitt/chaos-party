/**
 * Logik von Katz und Mäuse (rein, MG-161): Mäuse sammeln Käse und bringen ihn ins Mauseloch, die
 * Katze springt sie an. Jedes Stück im Arm bremst. Gefangene stecken im Wollknäuel, bis ein
 * Freund sie berührt oder sie sich selbst freiknabbern.
 */
import {
  createWalker,
  distance,
  isDashing,
  randomInBounds,
  resolveBumps,
  setWalkerStick,
  SoloRules,
  stepWalker,
  tryDash,
  type Bounds,
  type HighlightRule,
  type Point,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const CAT_RULES = {
  halfX: 6.8,
  halfZ: 4.2,
  /** Mauselöcher in den Ecken: Hier zählt der Käse, und die Katze passt nicht hinein. */
  holes: [
    { x: 6.2, z: 3.6 },
    { x: -6.2, z: -3.6 },
  ],
  holeR: 1.05,
  cheeses: 6,
  cheeseBackS: 1,
  grab: 0.75,
  carry: 3,
  /** Tempo der Maus; je Stück Käse langsamer. */
  mouse: 4.3,
  perCheese: 0.62,
  /** Tempo der Katze gegen eine, zwei und drei Mäuse. */
  cat: [3.2, 3.2, 3.3],
  pounce: { dashFactor: 3, dashS: 0.3 },
  /** Pause zwischen zwei Sprüngen gegen eine, zwei und drei Mäuse. */
  pounceRestS: [2.4, 3.1, 3.1],
  scurry: { dashFactor: 1.9, dashS: 0.25, dashCooldownS: 2.6 },
  reach: 0.85,
  /** Im Knäuel: so lange allein, danach Schonzeit. */
  trapS: 5,
  safeS: 1.4,
  /** Punkte der Katze je Fang gegen eine, zwei, drei Mäuse. */
  caught: [1, 2, 2],
} as const;

const FIELD: Bounds = { kind: 'rect', halfX: CAT_RULES.halfX, halfZ: CAT_RULES.halfZ };
const SCURRY = { speed: CAT_RULES.mouse, ...CAT_RULES.scurry };
const BUMP = { bodyRadius: 0.4, knockback: 0, stunS: 0 };

export interface Runner extends WalkerState {
  readonly slot: Slot;
  /** Käse im Arm (Katze: 0). */
  cheese: number;
  /** Im Knäuel bis … (0 = frei). */
  trappedUntil: number;
  safeUntil: number;
}

export interface Cheese {
  readonly id: number;
  x: number;
  z: number;
  /** Liegt da ab … */
  readyAt: number;
}

export type CatEvent =
  | { readonly type: 'dash' | 'bite' | 'freed' | 'loose'; readonly who: Runner }
  | { readonly type: 'home' | 'caught'; readonly who: Runner; readonly points: number };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'faenge', min: 3, text: (name, n) => `${name} fängt ${n} Mäuse.` },
  { kind: 'top', stat: 'befreit', min: 2, text: (name, n) => `${name} befreit ${n}× Freunde.` },
  { kind: 'top', stat: 'volle', min: 1, text: (name) => `${name} schleppt den dicksten Käse.` },
];

export class CatLogic extends SoloRules<'faenge' | 'befreit' | 'volle'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly cat: Runner;
  readonly mice: readonly Runner[];
  readonly runners: readonly Runner[];
  readonly cheeses: Cheese[];

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number, solo?: Slot) {
    super(slots, rng, timeLimitMs, solo);
    const runner = (slot: Slot, x: number, z: number): Runner => ({
      ...createWalker(x, z, Math.atan2(-x, -z)),
      ...{ slot, cheese: 0, trappedUntil: 0, safeUntil: 0 },
    });
    this.cat = runner(this.solo, 0, 0);
    this.mice = this.rest.map((slot, index) => {
      const hole = CAT_RULES.holes[index % 2] ?? CAT_RULES.holes[0];
      return runner(slot, hole.x * 0.92, hole.z * (index === 2 ? 0.3 : 0.92));
    });
    this.runners = [this.cat, ...this.mice];
    this.cheeses = Array.from({ length: CAT_RULES.cheeses }, (_, id) => ({
      id,
      ...this.spot(),
      readyAt: 0,
    }));
  }

  private spot(): Point {
    for (let tries = 0; ; tries++) {
      const at = randomInBounds(() => this.rng.next(), FIELD, 0.7);
      const far = CAT_RULES.holes.every((hole) => distance(hole, at) > 3);
      if (far || tries > 12) return at;
    }
  }

  runner(slot: Slot): Runner | undefined {
    return this.runners.find((entry) => entry.slot === slot);
  }

  isTrapped(who: Runner): boolean {
    return this.clock.time < who.trappedUntil;
  }

  isHome(at: Point): boolean {
    return CAT_RULES.holes.some((hole) => distance(hole, at) < CAT_RULES.holeR);
  }

  speedOf(who: Runner): number {
    if (who === this.cat) return this.perRival(CAT_RULES.cat);
    return CAT_RULES.mouse - who.cheese * CAT_RULES.perCheese;
  }

  setStick(slot: Slot, x: number, y: number): null {
    const who = this.runner(slot);
    if (who) setWalkerStick(who, x, y);
    return null;
  }

  dash(slot: Slot): CatEvent | null {
    const who = this.runner(slot);
    if (!who || this.finished || this.isTrapped(who)) return null;
    const dashCooldownS = this.perRival(CAT_RULES.pounceRestS);
    const rules = who === this.cat ? { speed: 1, dashCooldownS, ...CAT_RULES.pounce } : SCURRY;
    return tryDash(who, this.clock.time, rules) ? { type: 'dash', who } : null;
  }

  step(dt: number): CatEvent[] {
    if (this.finished) return [];
    const events: CatEvent[] = [];
    const before = this.clock.time;
    this.clock.tick(dt);
    const now = this.clock.time;
    for (const who of this.runners) {
      if (who.trappedUntil > before && who.trappedUntil <= now) this.free(who, 'loose', events);
      if (this.isTrapped(who)) continue;
      const { dashFactor, dashS } = who === this.cat ? CAT_RULES.pounce : CAT_RULES.scurry;
      const rules = { speed: this.speedOf(who), dashFactor, dashS, dashCooldownS: 0 };
      stepWalker(who, dt, now, rules, FIELD);
    }
    resolveBumps(
      this.mice.filter((mouse) => !this.isTrapped(mouse)),
      now + 99,
      BUMP,
      FIELD,
    );
    this.keepCatOut();
    for (const mouse of this.mice) if (!this.isTrapped(mouse)) this.scamper(mouse, now, events);
    for (const mouse of this.mice) {
      const open = !this.isTrapped(mouse) && now >= mouse.safeUntil && !this.isHome(mouse);
      if (!open || !isDashing(this.cat, now)) continue;
      if (distance(this.cat, mouse) < CAT_RULES.reach) this.trap(mouse, now, events);
    }
    return events;
  }

  private keepCatOut(): void {
    for (const hole of CAT_RULES.holes) {
      const d = distance(this.cat, hole);
      const gap = CAT_RULES.holeR + 0.35;
      if (d >= gap || d === 0) continue;
      this.cat.x = hole.x + ((this.cat.x - hole.x) / d) * gap;
      this.cat.z = hole.z + ((this.cat.z - hole.z) / d) * gap;
    }
  }

  private scamper(mouse: Runner, now: number, events: CatEvent[]): void {
    if (mouse.cheese > 0 && this.isHome(mouse)) {
      this.board.add(mouse.slot, mouse.cheese);
      if (mouse.cheese >= CAT_RULES.carry) this.tally.count(mouse.slot, 'volle');
      events.push({ type: 'home', who: mouse, points: mouse.cheese });
      mouse.cheese = 0;
    }
    for (const cheese of this.cheeses) {
      if (mouse.cheese >= CAT_RULES.carry || now < cheese.readyAt) continue;
      if (distance(cheese, mouse) > CAT_RULES.grab) continue;
      mouse.cheese++;
      Object.assign(cheese, this.spot(), { readyAt: now + CAT_RULES.cheeseBackS });
      events.push({ type: 'bite', who: mouse });
    }
    for (const friend of this.mice) {
      if (friend === mouse || !this.isTrapped(friend)) continue;
      if (distance(friend, mouse) > 0.9) continue;
      this.tally.count(mouse.slot, 'befreit');
      this.free(friend, 'freed', events);
    }
  }

  private trap(mouse: Runner, now: number, events: CatEvent[]): void {
    const points = this.perRival(CAT_RULES.caught);
    this.board.add(this.cat.slot, points);
    this.tally.count(this.cat.slot, 'faenge');
    mouse.cheese = 0;
    mouse.trappedUntil = now + CAT_RULES.trapS;
    mouse.dashUntil = 0;
    events.push({ type: 'caught', who: mouse, points });
  }

  private free(mouse: Runner, type: 'freed' | 'loose', events: CatEvent[]): void {
    mouse.trappedUntil = 0;
    mouse.safeUntil = this.clock.time + CAT_RULES.safeS;
    events.push({ type, who: mouse });
  }
}
