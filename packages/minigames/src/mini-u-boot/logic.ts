/**
 * Logik von Mini-U-Boot (rein, MG-137): ein Becken von der Seite (x quer, y Höhe über dem Grund).
 * Boote treiben mit Schwung im Wasser. Muscheln am Grund und Quallen darüber geben Perlen her;
 * Luft gibt es nur an der Oberfläche. Blasen tragen Getroffene hoch und schütteln Perlen heraus,
 * die wieder absinken.
 */
import {
  MatchRules,
  arenaLayout,
  clampStick,
  steeringDeltaV,
  type HighlightRule,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const SUB_RULES = {
  halfX: 7.2,
  /** Wasserspiegel über dem Grund (m). */
  surface: 6.4,
  floor: 0.55,
  radius: 0.6,
  move: { maxSpeed: 4.4, responsiveness: 2.4, maxAcceleration: 13 },
  /** Luft reicht so lange (s) und ist oben so schnell wieder voll (s). */
  airS: 13,
  refillS: 0.9,
  breatheY: 5.7,
  lowAir: 0.3,
  /** Ohne Luft steigt man hilflos auf und verliert so viele Perlen. */
  faintS: 1.6,
  faintLoss: 3,
  pearls: 10,
  growS: 0.5,
  /** Ab dieser Tiefe (y) sind Perlen groß (3), darüber klein (1). */
  deepY: 1.3,
  big: 3,
  bubble: { speed: 7.5, lifeS: 1.1, reach: 0.85, cooldownS: 1.5 },
  lift: { speed: 3.6, s: 1.15 },
  sink: 1.3,
} as const;

const R = SUB_RULES;
export const TANK = arenaLayout({ form: 'eckig', halfX: R.halfX, halfZ: 1.6 });

export interface Pearl {
  readonly id: number;
  readonly worth: number;
  x: number;
  y: number;
  /** Bis hierhin sinkt sie. */
  readonly rest: number;
  /** Gerade verloren: erst ab dann darf sie jemand nehmen. */
  readonly freeAt: number;
}

export interface Bubble {
  readonly id: number;
  readonly by: Slot;
  readonly way: 1 | -1;
  x: number;
  y: number;
  readonly until: number;
}

export interface Sub {
  readonly slot: Slot;
  x: number;
  y: number;
  vx: number;
  vy: number;
  way: 1 | -1;
  stick: { x: number; y: number };
  /** 1 = voll, 0 = leer. */
  air: number;
  /** In einer Blase bzw. ohne Luft: steigt auf und lenkt nicht. */
  liftUntil: number;
  faintUntil: number;
  readyAt: number;
}

export type SubEvent =
  | { readonly type: 'pearl'; readonly slot: Slot; readonly pearl: Pearl }
  | { readonly type: 'shoot'; readonly slot: Slot; readonly x: number; readonly y: number }
  | { readonly type: 'caught'; readonly slot: Slot; readonly by: Slot }
  | { readonly type: 'faint' | 'breath' | 'low'; readonly slot: Slot };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'tief', min: 3, text: (n, c) => `${n} holt ${c} große Perlen vom Grund.` },
  { kind: 'top', stat: 'blase', min: 2, text: (n, c) => `${n} schickt ${c}× jemanden nach oben.` },
  { kind: 'top', stat: 'luft', text: (n) => `${n} vergisst beim Tauchen das Atmen.` },
];

export class SubLogic extends MatchRules<'tief' | 'blase' | 'luft'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly subs: Sub[];
  readonly pearls: Pearl[] = [];
  readonly bubbles: Bubble[] = [];
  private nextId = 0;
  private growAt = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.subs = slots.map((slot, index) => {
      const x = (index - (slots.length - 1) / 2) * 3.2;
      return {
        ...{ slot, x, y: R.surface - 0.4, vx: 0, vy: 0, way: x > 0 ? -1 : 1, air: 1 },
        ...{ stick: { x: 0, y: 0 }, liftUntil: 0, faintUntil: 0, readyAt: 0 },
      };
    });
    while (this.pearls.length < R.pearls) this.grow();
  }

  sub(slot: Slot): Sub | undefined {
    return this.subs.find((sub) => sub.slot === slot);
  }

  steer(slot: Slot, x: number, y: number): void {
    const sub = this.sub(slot);
    if (!sub) return;
    sub.stick = clampStick(x, y);
    if (Math.abs(x) > 0.25 && !this.helpless(sub)) sub.way = x > 0 ? 1 : -1;
  }

  helpless(sub: Sub): boolean {
    return this.clock.time < Math.max(sub.liftUntil, sub.faintUntil);
  }

  press(slot: Slot): SubEvent | null {
    const sub = this.sub(slot);
    const now = this.clock.time;
    if (!sub || this.finished || this.helpless(sub) || now < sub.readyAt) return null;
    sub.readyAt = now + R.bubble.cooldownS;
    const { way, y } = sub;
    const x = sub.x + way * 0.9;
    this.bubbles.push({ id: this.nextId++, by: slot, way, x, y, until: now + R.bubble.lifeS });
    // Rückstoß: Das eigene Boot schwimmt ein Stück zurück.
    sub.vx -= way * 1.2;
    return { type: 'shoot', slot, x, y };
  }

  step(dt: number): SubEvent[] {
    if (this.finished) return [];
    const events: SubEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    if (this.pearls.length < R.pearls && now >= this.growAt) this.grow();
    for (const pearl of this.pearls) {
      if (pearl.y > pearl.rest) pearl.y = Math.max(pearl.rest, pearl.y - R.sink * dt);
    }
    for (const sub of this.subs) {
      this.move(sub, dt);
      this.breathe(sub, dt, events);
      this.collect(sub, events);
    }
    this.nudge();
    this.flyBubbles(dt, events);
    return events;
  }

  private move(sub: Sub, dt: number): void {
    const helpless = this.helpless(sub);
    const stick = helpless ? { x: 0, y: R.lift.speed / R.move.maxSpeed } : sub.stick;
    const delta = steeringDeltaV({ x: sub.vx, z: sub.vy }, stick, dt, R.move);
    sub.vx += delta.x;
    sub.vy += delta.z;
    sub.x += sub.vx * dt;
    sub.y += sub.vy * dt;
    const [limitX, top] = [R.halfX - R.radius, R.surface - 0.25];
    if (Math.abs(sub.x) > limitX) [sub.x, sub.vx] = [Math.sign(sub.x) * limitX, sub.vx * -0.3];
    if (sub.y < R.floor) [sub.y, sub.vy] = [R.floor, 0];
    if (sub.y > top) [sub.y, sub.vy] = [top, 0];
  }

  private breathe(sub: Sub, dt: number, events: SubEvent[]): void {
    const { slot } = sub;
    const now = this.clock.time;
    if (sub.y >= R.breatheY) {
      const before = sub.air;
      sub.air = Math.min(1, sub.air + dt / R.refillS);
      if (before < 1 && sub.air === 1) events.push({ type: 'breath', slot });
      return;
    }
    if (now < sub.faintUntil) return;
    const before = sub.air;
    sub.air = Math.max(0, sub.air - dt / R.airS);
    if (before > R.lowAir && sub.air <= R.lowAir) events.push({ type: 'low', slot });
    if (sub.air > 0) return;
    sub.faintUntil = now + R.faintS;
    sub.air = 0.05;
    this.lose(sub, R.faintLoss);
    this.tally.count(slot, 'luft');
    events.push({ type: 'faint', slot });
  }

  private collect(sub: Sub, events: SubEvent[]): void {
    if (this.helpless(sub)) return;
    const now = this.clock.time;
    const reach = R.radius + 0.25;
    const index = this.pearls.findIndex(
      ({ freeAt, x, y }) => now >= freeAt && Math.hypot(x - sub.x, y - sub.y) < reach,
    );
    const pearl = this.pearls[index];
    if (!pearl) return;
    this.pearls.splice(index, 1);
    this.growAt = Math.max(this.growAt, now + R.growS);
    this.board.add(sub.slot, pearl.worth);
    if (pearl.worth === R.big) this.tally.count(sub.slot, 'tief');
    events.push({ type: 'pearl', slot: sub.slot, pearl });
  }

  /** Verlorene Perlen sinken einzeln wieder zum Grund. */
  private lose(sub: Sub, count: number): void {
    const lost = Math.min(count, this.board.get(sub.slot));
    this.board.add(sub.slot, -lost);
    for (let n = 0; n < lost; n++) {
      const x = sub.x + (this.rng.next() * 2 - 1) * 1.1;
      this.addPearl(Math.max(-R.halfX + 0.6, Math.min(R.halfX - 0.6, x)), sub.y, 1, 0.6);
    }
  }

  private addPearl(x: number, y: number, worth: number, waitS: number, rest = 0.35): void {
    const freeAt = this.clock.time + waitS;
    this.pearls.push({ id: this.nextId++, x, y, worth, rest, freeAt });
  }

  /** Boote schieben sich sanft auseinander. */
  private nudge(): void {
    this.subs.forEach((a, index) => {
      for (const b of this.subs.slice(index + 1)) {
        const [dx, dy] = [b.x - a.x, b.y - a.y];
        const gap = Math.hypot(dx, dy) || 1;
        const push = (R.radius * 2 - gap) / 2;
        if (push <= 0) continue;
        a.x -= (dx / gap) * push;
        a.y -= (dy / gap) * push;
        b.x += (dx / gap) * push;
        b.y += (dy / gap) * push;
      }
    });
  }

  private flyBubbles(dt: number, events: SubEvent[]): void {
    const now = this.clock.time;
    for (const bubble of [...this.bubbles]) {
      bubble.x += bubble.way * R.bubble.speed * dt;
      const hit = this.subs.find((sub) => {
        const near = Math.hypot(sub.x - bubble.x, sub.y - bubble.y) < R.bubble.reach;
        return near && sub.slot !== bubble.by && !this.helpless(sub);
      });
      if (hit) {
        hit.liftUntil = now + R.lift.s;
        this.lose(hit, 1);
        this.tally.count(bubble.by, 'blase');
        events.push({ type: 'caught', slot: hit.slot, by: bubble.by });
      }
      if (!hit && now < bubble.until && Math.abs(bubble.x) < R.halfX) continue;
      this.bubbles.splice(this.bubbles.indexOf(bubble), 1);
    }
  }

  /** Neue Perle: große in Muscheln am Grund, kleine schweben auf halber Höhe. */
  private grow(): void {
    this.growAt = this.clock.time + R.growS;
    for (let attempt = 0; attempt < 16; attempt++) {
      const x = (this.rng.next() * 2 - 1) * (R.halfX - 0.8);
      const deep = this.rng.next() < 0.45;
      const y = deep ? 0.45 : 1.8 + this.rng.next() * 2.4;
      const free =
        this.pearls.every((one) => Math.hypot(one.x - x, one.y - y) > 1.3) &&
        this.subs.every((sub) => Math.hypot(sub.x - x, sub.y - y) > 1.6);
      if (!free) continue;
      this.addPearl(x, y, deep ? R.big : 1, 0, y);
      return;
    }
  }
}
