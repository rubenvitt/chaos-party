/**
 * Logik von Papierflieger-Post (rein, MG-068): Hinten fährt ein endloser Postzug mit Briefkästen
 * vorbei. Der Stick dreht den Flieger, A schickt ihn los; unterwegs drückt der Wind ihn zur Seite.
 * Nach einem Treffer ist der Kasten kurz zu.
 */
import { MatchRules, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const POST_RULES = {
  halfX: 8,
  trackZ: 8.5,
  startZ: 0.4,
  maxAngle: 0.95,
  turn: 1.5,
  speed: 5.6,
  restS: 0.8,
  /** Briefkästen auf dem Zug: Zahl, Abstand, Tempo; hinten raus kommen sie vorne wieder rein. */
  boxes: 7,
  gap: 2.7,
  trainSpeed: 1.35,
  hitR: 0.62,
  centreR: 0.24,
  values: [1, 2, 2, 3, 3, 5],
  closedS: 2.5,
  /** Wind: größte Seitenbeschleunigung, Dauer, Vorwarnung. */
  wind: 2,
  windS: [5, 8],
  warnS: 1.4,
} as const;

export interface Letterbox {
  readonly id: number;
  x: number;
  value: number;
  closedUntil: number;
}

export interface Plane {
  readonly id: number;
  readonly slot: Slot;
  x: number;
  z: number;
  vx: number;
  readonly vz: number;
}

export interface Sender {
  readonly slot: Slot;
  readonly x: number;
  aim: number;
  stickX: number;
  readyAt: number;
}

export type PostEvent =
  | { readonly type: 'throw'; readonly slot: Slot }
  | {
      readonly type: 'hit' | 'centre' | 'closed' | 'miss';
      readonly slot: Slot;
      readonly x: number;
      readonly points: number;
    }
  | { readonly type: 'warn' | 'wind' };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'mitte',
    min: 2,
    text: (name, n) => `${name} trifft ${n}× genau die Mitte.`,
  },
  { kind: 'top', stat: 'zu', min: 2, text: (name, n) => `${name} steht ${n}× vor vollen Kästen.` },
  { kind: 'top', stat: 'daneben', min: 6, text: (name, n) => `${name} schickt ${n} Irrläufer.` },
];

export class PostLogic extends MatchRules<'mitte' | 'zu' | 'daneben'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly senders: Sender[];
  readonly boxes: Letterbox[];
  planes: Plane[] = [];
  /** Seitenbeschleunigung jetzt und angekündigte nächste (`null` = noch keine). */
  wind = 0;
  nextWind: number | null = null;
  readonly direction: 1 | -1;
  private windAt = 0;
  private serial = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    const { boxes, gap } = POST_RULES;
    this.direction = rng.next() < 0.5 ? 1 : -1;
    this.senders = slots.map((slot, index) => {
      const x = ((index + 0.5) / slots.length - 0.5) * 11;
      return { slot, x, aim: 0, stickX: 0, readyAt: 0 };
    });
    this.boxes = Array.from({ length: boxes }, (_, id) => {
      const x = (id - (boxes - 1) / 2) * gap;
      return { id, x, value: rng.pick(POST_RULES.values), closedUntil: 0 };
    });
    this.wind = this.gust();
    this.windAt = this.between(POST_RULES.windS);
  }

  sender(slot: Slot): Sender | undefined {
    return this.senders.find((who) => who.slot === slot);
  }

  isClosed(box: Letterbox): boolean {
    return this.clock.time < box.closedUntil;
  }

  setStick(slot: Slot, x: number): null {
    const who = this.sender(slot);
    if (who) who.stickX = x;
    return null;
  }

  /** Flugdauer bis zum Zug bei diesem Winkel. */
  static flightS(angle: number): number {
    return (POST_RULES.trackZ - POST_RULES.startZ) / (POST_RULES.speed * Math.cos(angle));
  }

  throwPlane(slot: Slot): PostEvent | null {
    const who = this.sender(slot);
    const { restS, speed, startZ } = POST_RULES;
    if (!who || this.finished || this.clock.time < who.readyAt) return null;
    who.readyAt = this.clock.time + restS;
    const [vx, vz] = [Math.sin(who.aim) * speed, Math.cos(who.aim) * speed];
    this.planes.push({ id: this.serial++, slot, x: who.x, z: startZ, vx, vz });
    return { type: 'throw', slot };
  }

  step(dt: number): PostEvent[] {
    if (this.finished) return [];
    const R = POST_RULES;
    const events: PostEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    this.blow(now, events);
    const loop = R.boxes * R.gap;
    for (const box of this.boxes) {
      box.x += this.direction * R.trainSpeed * dt;
      if (box.x * this.direction <= loop / 2) continue;
      box.x -= this.direction * loop;
      box.value = this.rng.pick(R.values);
      box.closedUntil = 0;
    }
    for (const who of this.senders) {
      const aim = who.aim + who.stickX * R.turn * dt;
      who.aim = Math.max(-R.maxAngle, Math.min(R.maxAngle, aim));
    }
    for (const plane of this.planes) {
      plane.vx += this.wind * dt;
      plane.x += plane.vx * dt;
      plane.z += plane.vz * dt;
    }
    for (const plane of this.planes.filter(({ z }) => z >= R.trackZ)) {
      events.push(this.arrive(plane, now));
    }
    this.planes = this.planes.filter(({ z }) => z < R.trackZ);
    return events;
  }

  private blow(now: number, events: PostEvent[]): void {
    const { warnS, windS } = POST_RULES;
    if (this.nextWind === null && now >= this.windAt - warnS) {
      this.nextWind = this.gust();
      events.push({ type: 'warn' });
    }
    if (now < this.windAt) return;
    this.wind = this.nextWind ?? this.wind;
    this.nextWind = null;
    this.windAt = now + this.between(windS);
    events.push({ type: 'wind' });
  }

  private arrive({ slot, x }: Plane, now: number): PostEvent {
    const R = POST_RULES;
    const box = this.boxes.find((other) => Math.abs(other.x - x) < R.hitR);
    if (!box) {
      this.tally.count(slot, 'daneben');
      return { type: 'miss', slot, x, points: 0 };
    }
    if (this.isClosed(box)) {
      this.tally.count(slot, 'zu');
      return { type: 'closed', slot, x: box.x, points: 0 };
    }
    const centre = Math.abs(box.x - x) < R.centreR;
    const points = box.value + (centre ? 1 : 0);
    if (centre) this.tally.count(slot, 'mitte');
    box.closedUntil = now + R.closedS;
    this.board.add(slot, points);
    return { type: centre ? 'centre' : 'hit', slot, x: box.x, points };
  }

  /** Neue Windstärke, deutlich anders als die alte. */
  private gust(): number {
    const { wind } = POST_RULES;
    const next = this.rng.pick([-1, -0.5, 0, 0.5, 1]) * wind;
    return next === this.wind ? (next === 0 ? wind : -next) : next;
  }

  private between([low, high]: readonly [number, number]): number {
    return low + this.rng.next() * (high - low);
  }
}
