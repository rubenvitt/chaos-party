/**
 * Logik vom Riesenhuhn (rein, MG-167): Das Huhn scharrt beim Laufen Körner frei, die Küken picken
 * sie auf. Dafür müssen sie dicht hinterher, genau dorthin, wo es seine Eierbomben legt. Eier
 * wachsen im Bauch nach und machen das Huhn schwer.
 */
import {
  clampToBounds,
  createWalker,
  distance,
  isMoving,
  isStunned,
  polar,
  resolveBumps,
  setWalkerStick,
  SoloRules,
  stepWalker,
  stunWalker,
  tryDash,
  type Bounds,
  type HighlightRule,
  type Point,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const HEN_RULES = {
  radius: 7,
  /** Tempo des Huhns ohne Ei, je Ei im Bauch langsamer. */
  hen: 4.4,
  perEgg: 0.55,
  belly: 4,
  /** Ein neues Ei wächst in … s gegen eins, zwei, drei Küken. */
  eggS: [1.9, 1.6, 1.4],
  layRestS: 0.35,
  fuseS: 0.85,
  blast: 2.15,
  chick: 3.5,
  flutter: { dashFactor: 2, dashS: 0.26, dashCooldownS: 2.2 },
  /** Bekleckert: so lange hilflos, danach Schonzeit. */
  splatS: 1.6,
  safeS: 1.2,
  hit: [7, 4, 4],
  /** Trifft ein Ei niemanden, liegen da so viele Körner. */
  dud: [2, 1, 2],
  /** Alle … Meter scharrt es ein Korn frei; es liegt … s. */
  scratch: [6, 5, 3],
  grainS: 7,
  maxGrains: 16,
  grab: 0.65,
  /** Steht es herum, liegt alle … s ein Korn am Rand gegenüber. */
  idleS: [1.45, 1.5, 1.3],
} as const;

const YARD: Bounds = { kind: 'circle', radius: HEN_RULES.radius };

export interface Chick extends WalkerState {
  readonly slot: Slot;
  safeUntil: number;
}

export interface Egg extends Point {
  readonly id: number;
  readonly burstAt: number;
}

export interface Grain extends Point {
  readonly id: number;
  readonly goneAt: number;
}

export type HenEvent =
  | { readonly type: 'lay' | 'burst'; readonly at: Point }
  | { readonly type: 'grain' | 'flutter'; readonly who: Chick }
  | { readonly type: 'splat'; readonly who: Chick; readonly points: number };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'doppel',
    min: 1,
    text: (name) => `${name} trifft zwei Küken mit einem Ei.`,
  },
  { kind: 'top', stat: 'koerner', min: 8, text: (name, n) => `${name} pickt ${n} Körner auf.` },
  { kind: 'top', stat: 'bekleckert', min: 3, text: (name, n) => `${name} wird ${n}× bekleckert.` },
];

export class HenLogic extends SoloRules<'doppel' | 'koerner' | 'bekleckert'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly hen: WalkerState;
  readonly chicks: readonly Chick[];
  eggs: Egg[] = [];
  grains: Grain[] = [];
  /** Fertige Eier im Bauch. */
  belly = 2;
  private growing = 0;
  private layAt = 0.8;
  private walked = 0;
  private idle = 0;
  private serial = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number, solo?: Slot) {
    super(slots, rng, timeLimitMs, solo);
    this.hen = createWalker(0, 1.5, Math.PI);
    this.chicks = this.rest.map((slot, index) => ({
      ...createWalker((index - (this.rest.length - 1) / 2) * 1.8, -3.6, 0),
      ...{ slot, safeUntil: 1 },
    }));
    for (let n = 0; n < 3; n++) this.sprinkle({ x: (n - 1) * 2, z: -0.5 });
  }

  chick(slot: Slot): Chick | undefined {
    return this.chicks.find((chick) => chick.slot === slot);
  }

  get henSpeed(): number {
    return HEN_RULES.hen - this.belly * HEN_RULES.perEgg;
  }

  setStick(slot: Slot, x: number, y: number): null {
    const who = slot === this.solo ? this.hen : this.chick(slot);
    if (who) setWalkerStick(who, x, y);
    return null;
  }

  press(slot: Slot): HenEvent | null {
    if (this.finished) return null;
    const now = this.clock.time;
    const chick = this.chick(slot);
    if (chick) {
      const rules = { speed: HEN_RULES.chick, ...HEN_RULES.flutter };
      return tryDash(chick, now, rules) ? { type: 'flutter', who: chick } : null;
    }
    if (slot !== this.solo || this.belly < 1 || now < this.layAt) return null;
    this.belly--;
    this.layAt = now + HEN_RULES.layRestS;
    const { heading } = this.hen;
    const at = clampToBounds(
      this.hen.x - Math.sin(heading) * 0.9,
      this.hen.z - Math.cos(heading) * 0.9,
      YARD,
    );
    this.eggs.push({ id: this.serial++, ...at, burstAt: now + HEN_RULES.fuseS });
    return { type: 'lay', at };
  }

  private sprinkle(at: Point): void {
    if (this.grains.length >= HEN_RULES.maxGrains) return;
    const x = at.x + (this.rng.next() - 0.5) * 1.6;
    const z = at.z + (this.rng.next() - 0.5) * 1.6;
    const goneAt = this.clock.time + HEN_RULES.grainS;
    this.grains.push({ id: this.serial++, ...clampToBounds(x, z, YARD), goneAt });
  }

  step(dt: number): HenEvent[] {
    if (this.finished) return [];
    const events: HenEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    this.strut(dt);
    for (const chick of this.chicks) {
      stepWalker(chick, dt, now, { speed: HEN_RULES.chick, ...HEN_RULES.flutter }, YARD);
    }
    resolveBumps(this.chicks, now + 99, { bodyRadius: 0.35, knockback: 0, stunS: 0 }, YARD);
    for (const chick of this.chicks) {
      // Unter das Huhn passt niemand.
      const d = distance(chick, this.hen) || 1;
      if (d < 1) {
        const x = this.hen.x + (chick.x - this.hen.x) / d;
        Object.assign(chick, clampToBounds(x, this.hen.z + (chick.z - this.hen.z) / d, YARD));
      }
      if (!isStunned(chick, now)) this.peck(chick, events);
    }
    this.grains = this.grains.filter((grain) => now < grain.goneAt);
    this.eggs = this.eggs.filter((egg) => now < egg.burstAt || this.burst(egg, now, events));
    return events;
  }

  private strut(dt: number): void {
    const { hen } = this;
    if (this.belly < HEN_RULES.belly) {
      this.growing += dt / this.perRival(HEN_RULES.eggS);
      if (this.growing >= 1) {
        this.growing = 0;
        this.belly++;
      }
    }
    this.idle += dt;
    if (this.idle > this.perRival(HEN_RULES.idleS)) {
      this.idle = 0;
      // Am Rand gegenüber: Wer nur herumsteht, bewacht nichts.
      const away = Math.atan2(-hen.z, -hen.x) + (this.rng.next() - 0.5) * 3;
      this.sprinkle(polar(away, HEN_RULES.radius - 1.2));
    }
    if (!isMoving(hen)) return;
    hen.heading = Math.atan2(hen.stickX, hen.stickY);
    const [x, z] = [hen.x, hen.z];
    const reach = this.henSpeed * dt;
    Object.assign(hen, clampToBounds(x + hen.stickX * reach, z + hen.stickY * reach, YARD));
    this.walked += Math.hypot(hen.x - x, hen.z - z);
    if (this.walked < this.perRival(HEN_RULES.scratch)) return;
    this.walked = 0;
    this.idle = 0;
    this.sprinkle({ x: hen.x - Math.sin(hen.heading), z: hen.z - Math.cos(hen.heading) });
  }

  private peck(chick: Chick, events: HenEvent[]): void {
    const index = this.grains.findIndex((grain) => distance(grain, chick) < HEN_RULES.grab);
    if (index < 0) return;
    this.grains.splice(index, 1);
    this.board.add(chick.slot, 1);
    this.tally.count(chick.slot, 'koerner');
    events.push({ type: 'grain', who: chick });
  }

  /** Platzt; liefert `false`, damit das Ei verschwindet. */
  private burst(egg: Egg, now: number, events: HenEvent[]): false {
    events.push({ type: 'burst', at: { x: egg.x, z: egg.z } });
    const points = this.perRival(HEN_RULES.hit);
    const hit = this.chicks.filter(
      (chick) => now >= chick.safeUntil && distance(chick, egg) < HEN_RULES.blast,
    );
    for (const who of hit) {
      stunWalker(who, now, HEN_RULES.splatS);
      who.safeUntil = who.stunUntil + HEN_RULES.safeS;
      this.board.add(this.solo, points);
      this.tally.count(who.slot, 'bekleckert');
      events.push({ type: 'splat', who, points });
    }
    // Daneben: Aus dem Ei wird Futter.
    if (hit.length === 0) for (let n = 0; n < this.perRival(HEN_RULES.dud); n++) this.sprinkle(egg);
    if (hit.length > 1) this.tally.count(this.solo, 'doppel');
    return false;
  }
}
