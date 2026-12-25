/**
 * Logik der Eimerkette (rein, MG-180): Am Brunnen in der Mitte füllt A einen Eimer, unterwegs wirft A
 * ihn zur Partnerin oder zum Partner, am eigenen Baumhaus gießt A ihn über die Kerzen. Volle Eimer
 * machen langsam. Mit leeren Händen piekst A ein Loch in den Eimer von drüben, dann läuft er aus.
 */
import {
  createWalker,
  distance,
  isMoving,
  isStunned,
  keepApart,
  PairRules,
  setWalkerStick,
  stepWalker,
  strollRules,
  type Crews,
  type HighlightRule,
  type Point,
  type Side,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const BUCKET_RULES = {
  halfX: 7.2,
  halfZ: 3.6,
  body: 0.42,
  walk: [4.9, 5.6, 4.9],
  /** Tempo mit vollem Eimer (Anteil). */
  laden: [0.6, 0.57, 0.55],
  well: { x: 0, z: 0 },
  wellR: 0.85,
  wellReach: 1.6,
  fillS: 0.7,
  house: 6.2,
  houseReach: 1.7,
  /** Kerzen je Haus; so schnell geht wieder eine an. */
  candles: 8,
  lightS: 0.5,
  /** Voller Eimer löscht so viele. */
  pour: [3, 5, 3],
  /** Wurf: Weite, Flugzeit, Fangkreis; daneben schwappt die Hälfte heraus. */
  throwR: 4,
  throwS: 0.55,
  catchR: 1.2,
  pokeR: 1.35,
  leak: 0.6,
  pokeS: 0.9,
} as const;

export interface Carrier extends WalkerState {
  readonly slot: Slot;
  readonly side: Side;
  /** Wasser im Eimer (0 = keiner). */
  water: number;
  hole: boolean;
  pokeAt: number;
  fillUntil: number;
}

export interface Flying {
  readonly id: number;
  readonly from: Point;
  readonly to: Slot;
  /** Landepunkt: wo die Person beim Wurf stand. */
  readonly at: Point;
  readonly start: number;
  readonly until: number;
  readonly water: number;
  readonly hole: boolean;
}

export type BucketEvent =
  | { readonly type: 'fill' | 'throw' | 'catch' | 'poke' | 'empty'; readonly who: Carrier }
  | { readonly type: 'spill'; readonly at: Point }
  | { readonly type: 'pour'; readonly who: Carrier; readonly out: number }
  | { readonly type: 'flare'; readonly side: Side };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'kerze', min: 5, text: (name, n) => `${name} löscht ${n} Kerzen.` },
  {
    kind: 'top',
    stat: 'gepiekst',
    min: 2,
    text: (name, n) => `${name} piekst ${n} Löcher in Eimer.`,
  },
  { kind: 'top', stat: 'gefangen', min: 3, text: (name, n) => `${name} fängt ${n} volle Eimer.` },
];

export class BucketLogic extends PairRules<'kerze' | 'gepiekst' | 'gefangen'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly carriers: readonly Carrier[];
  readonly flying: Flying[] = [];
  /** Brennende Kerzen je Haus. */
  readonly burning: [number, number] = [BUCKET_RULES.candles, BUCKET_RULES.candles];
  private readonly lightAt: [number, number] = [0, 0];
  private nextId = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number, crews?: Crews) {
    super(slots, rng, timeLimitMs, crews);
    this.carriers = slots.map((slot) => {
      const side = this.sideOf(slot);
      const dir = side === 0 ? -1 : 1;
      const first = this.crews[side].indexOf(slot) === 0;
      return {
        ...{ slot, side, water: 0, hole: false, pokeAt: -9, fillUntil: 0 },
        ...createWalker(dir * (first ? 2.6 : 5), first ? 0.8 : -0.8, -dir * (Math.PI / 2)),
      };
    });
  }

  carrier(slot: Slot): Carrier | undefined {
    return this.carriers.find((who) => who.slot === slot);
  }

  house(side: Side): Point {
    return { x: (side === 0 ? -1 : 1) * BUCKET_RULES.house, z: 0 };
  }

  setStick(slot: Slot, x: number, y: number): null {
    this.stir(slot, Math.hypot(x, y) > 0.1);
    const who = this.carrier(slot);
    if (who) setWalkerStick(who, x, y);
    return null;
  }

  press(slot: Slot): BucketEvent | null {
    const R = BUCKET_RULES;
    const who = this.carrier(slot);
    if (!who) return null;
    this.stir(slot, isMoving(who));
    const now = this.clock.time;
    if (who.water > 0) {
      if (now < who.fillUntil) return null;
      return distance(who, this.house(who.side)) <= R.houseReach ? this.pour(who) : this.toss(who);
    }
    if (distance(who, R.well) <= R.wellReach) {
      Object.assign(who, { water: 1, hole: false, fillUntil: now + R.fillS });
      return { type: 'fill', who };
    }
    return this.stab(who);
  }

  private pour(who: Carrier): BucketEvent {
    const { burning } = this;
    const out = Math.min(
      burning[who.side],
      Math.max(1, Math.round(who.water * this.bySize(who.side, BUCKET_RULES.pour))),
    );
    burning[who.side] -= out;
    this.lightAt[who.side] = this.clock.time + BUCKET_RULES.lightS;
    who.water = 0;
    this.credit(who.side, out);
    this.tally.count(who.slot, 'kerze', out);
    return { type: 'pour', who, out };
  }

  private toss(who: Carrier): BucketEvent | null {
    const R = BUCKET_RULES;
    const mate = this.carriers.find((other) => other.side === who.side && other !== who);
    if (!mate || distance(mate, who) > R.throwR) return null;
    const now = this.clock.time;
    this.flying.push({
      ...{
        id: this.nextId++,
        from: { x: who.x, z: who.z },
        to: mate.slot,
        at: { x: mate.x, z: mate.z },
      },
      ...{ start: now, until: now + R.throwS, water: who.water, hole: who.hole },
    });
    who.water = 0;
    return { type: 'throw', who };
  }

  private stab(who: Carrier): BucketEvent | null {
    const R = BUCKET_RULES;
    const now = this.clock.time;
    if (now < who.pokeAt + R.pokeS) return null;
    const victim = this.carriers.find(
      (other) =>
        other.side !== who.side && other.water > 0 && !other.hole && distance(other, who) < R.pokeR,
    );
    if (!victim) return null;
    who.pokeAt = now;
    victim.hole = true;
    this.tally.count(who.slot, 'gepiekst');
    return { type: 'poke', who: victim };
  }

  step(dt: number): BucketEvent[] {
    if (this.finished) return [];
    const R = BUCKET_RULES;
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: BucketEvent[] = [];
    const yard = { kind: 'rect', halfX: R.halfX - 0.4, halfZ: R.halfZ - 0.4 } as const;
    for (const who of this.carriers) {
      const share = who.water > 0 ? this.bySize(who.side, R.laden) : 1;
      if (now < who.fillUntil) continue;
      stepWalker(who, dt, now, strollRules(this.bySize(who.side, R.walk) * share), yard);
      const gap = distance(who, R.well) || 1e-6;
      const free = R.wellR + R.body;
      if (gap < free) Object.assign(who, { x: (who.x / gap) * free, z: (who.z / gap) * free });
      if (!who.hole || who.water <= 0) continue;
      who.water = Math.max(0, who.water - R.leak * dt);
      if (who.water === 0) events.push({ type: 'empty', who });
    }
    keepApart(this.carriers, R.body, yard);
    for (const bucket of [...this.flying]) {
      if (now < bucket.until) continue;
      this.flying.splice(this.flying.indexOf(bucket), 1);
      const who = this.carrier(bucket.to);
      const caught =
        who && who.water <= 0 && !isStunned(who, now) && distance(who, bucket.at) <= R.catchR;
      if (!who || !caught) {
        events.push({ type: 'spill', at: bucket.at });
        continue;
      }
      Object.assign(who, { water: bucket.water, hole: bucket.hole });
      this.tally.count(who.slot, 'gefangen');
      events.push({ type: 'catch', who });
    }
    for (const side of [0, 1] as const) {
      if (this.burning[side] >= R.candles) this.lightAt[side] = now + R.lightS;
      else if (now >= this.lightAt[side]) {
        this.burning[side]++;
        this.lightAt[side] = now + R.lightS;
        events.push({ type: 'flare', side });
      }
    }
    return events;
  }
}
