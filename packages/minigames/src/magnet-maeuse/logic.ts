/**
 * Logik von Magnet-Mäuse (rein, MG-005): Robotermäuse fahren träge über den Spielzimmerboden.
 * Freie Schrauben in der Nähe fliegen ihnen zu und kleben fest; je voller, desto langsamer. A
 * polt kurz um: Fremde Mäuse in der Nähe werden weggestoßen und verlieren einen Teil ihrer
 * Beute, die dann für alle herumliegt. Wer selbst gerade abstößt, verliert dabei nichts.
 */
import {
  MatchRules,
  clampToRect,
  createWalker,
  distance,
  nearestWithin,
  randomInBounds,
  resolveBumps,
  setWalkerStick,
  slideWalker,
  type Bounds,
  type HighlightRule,
  type SlidingWalker,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const MAGNET_RULES = {
  halfX: 7.2,
  halfZ: 4.6,
  speed: 5.4,
  /** Je Schraube langsamer, bis zum Mindesttempo. */
  loadDrag: 0.13,
  minSpeed: 3,
  /** Reichweite und Zug des Magneten auf freie Schrauben. */
  pullRadius: 2,
  /** Der Magnet hängt am Dynamo: Wer steht, zieht nur aus nächster Nähe an. */
  idlePullRadius: 0.9,
  dynamoSpeed: 1.5,
  pullAccel: 26,
  stickRadius: 0.6,
  /** Umpolen: Reichweite, Dauer, Abklingzeit, Stoß auf Mäuse und Schrauben. */
  pulseRadius: 2.5,
  pulseS: 0.6,
  pulseCooldownS: 2.6,
  pushMouse: 10,
  pushScrew: 8,
  /** Anteil der Beute, den ein Stoß löst (mindestens eine Schraube). */
  loss: 0.35,
  /** So lange zieht der Magnet einer gestoßenen Maus (und des Stoßenden) nicht. */
  dazedS: 1,
  screwDrag: 3,
  startScrews: 12,
  /** So viele Schrauben liegen höchstens frei; alle `everyS` fällt eine nach. */
  maxFree: 14,
  everyS: 0.75,
  finaleS: 9,
  finaleRain: 8,
} as const;

const FLOOR: Bounds = { kind: 'rect', halfX: MAGNET_RULES.halfX, halfZ: MAGNET_RULES.halfZ };
const SLIP = { responsiveness: 4.5, maxAcceleration: 26 };
const BUMP = { bodyRadius: 0.5, knockback: 0, stunS: 0 };

export interface Mouse extends SlidingWalker {
  readonly slot: Slot;
  /** Umgepolt bis, wieder bereit ab, Magnet zieht nicht bis. */
  pulseUntil: number;
  pulseReadyAt: number;
  dazedUntil: number;
}

export interface Screw {
  readonly id: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** Klebt an dieser Maus; `seat` = Platz auf dem Rücken. */
  owner: Slot | null;
  seat: number;
  freeSince: number;
}

export type MagnetEvent =
  | { readonly type: 'stick'; readonly slot: Slot }
  | { readonly type: 'pulse'; readonly who: Mouse; readonly hit: number }
  | { readonly type: 'rob'; readonly who: Mouse; readonly lost: number }
  | { readonly type: 'finale' };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'stoss',
    min: 4,
    text: (name, n) => `${name} schüttelt ${n} Schrauben los.`,
  },
  { kind: 'top', stat: 'verlust', min: 5, text: (name, n) => `${name} verliert ${n} Schrauben.` },
  {
    kind: 'top',
    stat: 'last',
    min: 9,
    text: (name, n) => `${name} schleppt bis zu ${n} Schrauben.`,
  },
];

export class MagnetLogic extends MatchRules<'stoss' | 'verlust' | 'last'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly mice: Mouse[];
  readonly screws: Screw[] = [];
  private nextDropAt: number = MAGNET_RULES.everyS;
  private nextId = 1;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, MAGNET_RULES.finaleS);
    this.mice = slots.map((slot, index) => {
      const x = index % 2 === 0 ? -5 : 5;
      const z = (index < 2 ? 1 : -1) * 2.8;
      const walker = createWalker(x, z, x < 0 ? Math.PI / 2 : -Math.PI / 2);
      return { slot, ...walker, vx: 0, vz: 0, pulseUntil: 0, pulseReadyAt: 0, dazedUntil: 0 };
    });
    for (let n = 0; n < MAGNET_RULES.startScrews; n++) this.drop();
  }

  mouse(slot: Slot): Mouse | undefined {
    return this.mice.find((mouse) => mouse.slot === slot);
  }

  load(slot: Slot): number {
    return this.board.get(slot);
  }

  setStick(slot: Slot, x: number, y: number): void {
    const mouse = this.mouse(slot);
    if (mouse) setWalkerStick(mouse, x, y);
  }

  /** Reichweite des Magneten: voll nur in Fahrt. */
  pullRange(mouse: Mouse): number {
    const { dynamoSpeed, pullRadius, idlePullRadius } = MAGNET_RULES;
    return Math.hypot(mouse.vx, mouse.vz) >= dynamoSpeed ? pullRadius : idlePullRadius;
  }

  pulsing(mouse: Mouse): boolean {
    return this.clock.time < mouse.pulseUntil;
  }

  /** A: umpolen. Stößt sofort alles in Reichweite weg. */
  pulse(slot: Slot): MagnetEvent[] {
    const who = this.mouse(slot);
    const now = this.clock.time;
    if (!who || this.finished || now < who.pulseReadyAt) return [];
    const { pulseS, pulseCooldownS, pulseRadius, pushMouse, pushScrew, dazedS } = MAGNET_RULES;
    who.pulseUntil = now + pulseS;
    who.pulseReadyAt = now + pulseCooldownS;
    const events: MagnetEvent[] = [];
    for (const screw of this.screws) {
      if (screw.owner === null && distance(screw, who) < pulseRadius) push(screw, who, pushScrew);
    }
    for (const other of this.mice) {
      if (other === who || distance(other, who) > pulseRadius || this.pulsing(other)) continue;
      push(other, who, pushMouse);
      other.dazedUntil = now + dazedS;
      const lost = this.shake(other);
      this.tally.count(slot, 'stoss', lost);
      this.tally.count(other.slot, 'verlust', lost);
      events.push({ type: 'rob', who: other, lost });
    }
    events.unshift({ type: 'pulse', who, hit: events.length });
    return events;
  }

  step(dt: number): MagnetEvent[] {
    if (this.finished) return [];
    const { clock } = this;
    const events: MagnetEvent[] = [];
    if (clock.tick(dt).finaleStarted) {
      events.push({ type: 'finale' });
      for (let n = 0; n < MAGNET_RULES.finaleRain; n++) this.drop();
    }
    const now = clock.time;
    if (now >= this.nextDropAt) {
      this.nextDropAt = now + MAGNET_RULES.everyS;
      const free = this.screws.filter((screw) => screw.owner === null).length;
      if (free < MAGNET_RULES.maxFree) this.drop();
    }
    for (const mouse of this.mice) {
      const { speed, loadDrag, minSpeed } = MAGNET_RULES;
      const pace = Math.max(minSpeed, speed - loadDrag * this.load(mouse.slot));
      slideWalker(mouse, dt, { speed: pace, slip: SLIP }, FLOOR);
    }
    resolveBumps(this.mice, now, BUMP, FLOOR);
    for (const screw of this.screws) if (screw.owner === null) this.pull(screw, now, dt, events);
    return events;
  }

  /** Freie Schraube: zur nächsten ziehenden Maus, sonst ausrollen. */
  private pull(screw: Screw, now: number, dt: number, events: MagnetEvent[]): void {
    const { pullRadius, pullAccel, stickRadius, screwDrag, halfX, halfZ } = MAGNET_RULES;
    const mouse = nearestWithin(this.mice, screw, pullRadius, (m) => {
      const on = !this.pulsing(m) && now >= m.dazedUntil;
      return on && distance(m, screw) <= this.pullRange(m);
    });
    if (mouse) {
      const gap = distance(mouse, screw);
      if (gap <= stickRadius) {
        screw.owner = mouse.slot;
        this.board.add(mouse.slot, 1);
        this.tally.peak(mouse.slot, 'last', this.load(mouse.slot));
        screw.seat = this.load(mouse.slot) - 1;
        events.push({ type: 'stick', slot: mouse.slot });
        return;
      }
      screw.vx += ((mouse.x - screw.x) / gap) * pullAccel * dt;
      screw.vz += ((mouse.z - screw.z) / gap) * pullAccel * dt;
    }
    const keep = Math.max(0, 1 - screwDrag * dt);
    screw.vx *= keep;
    screw.vz *= keep;
    const to = clampToRect(screw.x + screw.vx * dt, screw.z + screw.vz * dt, halfX, halfZ);
    Object.assign(screw, to);
  }

  /** Löst einen Teil der Beute; die Schrauben fliegen in alle Richtungen. */
  private shake(mouse: Mouse): number {
    const mine = this.screws.filter((screw) => screw.owner === mouse.slot);
    const lost = Math.ceil(mine.length * MAGNET_RULES.loss);
    for (const screw of mine.sort((a, b) => b.seat - a.seat).slice(0, lost)) {
      const angle = this.rng.next() * Math.PI * 2;
      const speed = 5 + this.rng.next() * 5;
      Object.assign(screw, { owner: null, x: mouse.x, z: mouse.z, freeSince: this.clock.time });
      screw.vx = Math.cos(angle) * speed;
      screw.vz = Math.sin(angle) * speed;
    }
    this.board.add(mouse.slot, -lost);
    return lost;
  }

  private drop(): void {
    const at = randomInBounds(() => this.rng.next(), FLOOR, 0.6);
    const id = this.nextId++;
    const freeSince = this.clock.time;
    this.screws.push({ id, ...at, vx: 0, vz: 0, owner: null, seat: 0, freeSince });
  }
}

/** Stößt `body` von `from` weg. */
function push(
  body: { x: number; z: number; vx: number; vz: number },
  from: { readonly x: number; readonly z: number },
  speed: number,
): void {
  const gap = Math.max(0.05, distance(body, from));
  body.vx += ((body.x - from.x) / gap) * speed;
  body.vz += ((body.z - from.z) / gap) * speed;
}
