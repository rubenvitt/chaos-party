/**
 * Logik von Pilzpflücker (rein, MG-003): Pilze sprießen auf dem Waldboden und wachsen in drei
 * Stufen (1, 3, 10 Punkte). Große Pilze wackeln und platzen nach einer Zeit, die niemand kennt:
 * warten oder nehmen, bevor es jemand anders tut? Fliegenpilze sind nichts zum Essen. Wer sie
 * antritt, zündet nach kurzer Lunte eine Sporenwolke (von allein platzen sie auch).
 */
import {
  HazardField,
  MatchRules,
  Spawner,
  createWalker,
  isStunned,
  nearestWithin,
  randomInBounds,
  resolveBumps,
  setWalkerStick,
  stepWalker,
  stunWalker,
  type Bounds,
  type HazardEvent,
  type HighlightRule,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const PILZ_RULES = {
  halfX: 7.4,
  halfZ: 4.4,
  speed: 4.4,
  /** Punkte je Stufe und wie lange die ersten beiden Stufen dauern. */
  points: [1, 3, 10],
  growS: [1.3, 1.5],
  /** Große Pilze platzen nach einer zufälligen Zeit in dieser Spanne. */
  ripeS: [1.0, 2.8],
  toadstoolChance: 0.24,
  reach: 1.05,
  /** Bücken nach einem Griff: Treffer kurz, daneben länger (A-Hämmern lohnt nicht). */
  pickS: 0.6,
  missS: 0.8,
  fuseS: 0.7,
  cloudRadius: 1.9,
  cloudS: 1.4,
  sneezeS: 1.3,
  minGap: 1.7,
  finaleS: 8,
} as const;

const SPAWNS = { firstS: 0.1, everyS: 0.95, finaleEveryS: 0.6, warnS: 0 } as const;
const MOSS: Bounds = { kind: 'rect', halfX: PILZ_RULES.halfX, halfZ: PILZ_RULES.halfZ };
const WALK = { speed: PILZ_RULES.speed, dashFactor: 1, dashS: 0, dashCooldownS: 0 };
const BUMP = { bodyRadius: 0.42, knockback: 0, stunS: 0 };

export interface Picker extends WalkerState {
  readonly slot: Slot;
  /** Bis dahin gebückt: weder laufen noch pflücken. */
  busyUntil: number;
}

export interface Mushroom {
  readonly id: number;
  readonly x: number;
  readonly z: number;
  readonly toadstool: boolean;
  readonly bornAt: number;
  /** Versteckt: wann er platzt. */
  readonly burstAt: number;
  /** Fliegenpilz mit brennender Lunte. */
  lit: boolean;
}

export type PilzEvent =
  | {
      readonly type: 'pick';
      readonly slot: Slot;
      readonly shroom: Mushroom;
      readonly points: number;
    }
  | { readonly type: 'burst' | 'kick'; readonly shroom: Mushroom }
  | { readonly type: 'cloud'; readonly change: HazardEvent }
  | { readonly type: 'sneeze'; readonly who: Picker }
  | { readonly type: 'miss' | 'finale' };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'gross', min: 3, text: (name, n) => `${name} erntet ${n} Riesenpilze.` },
  { kind: 'top', stat: 'niesen', min: 2, text: (name, n) => `${name} niest ${n}×. Gesundheit!` },
  { kind: 'top', stat: 'tritt', min: 2, text: (name, n) => `${name} zündet ${n} Fliegenpilze.` },
];

export class PilzLogic extends MatchRules<'gross' | 'niesen' | 'tritt'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly pickers: Picker[];
  readonly shrooms: Mushroom[] = [];
  readonly clouds = new HazardField();
  private readonly spawner = new Spawner(SPAWNS);
  private nextId = 1;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, PILZ_RULES.finaleS);
    this.pickers = slots.map((slot, index) => {
      const x = ((index + 0.5) / slots.length - 0.5) * 9;
      return { slot, ...createWalker(x, index % 2 === 0 ? -1.5 : 1.5), busyUntil: 0 };
    });
  }

  picker(slot: Slot): Picker | undefined {
    return this.pickers.find((picker) => picker.slot === slot);
  }

  setStick(slot: Slot, x: number, y: number): void {
    const picker = this.picker(slot);
    if (picker) setWalkerStick(picker, x, y);
  }

  /** Wachstumsstufe 0–2. */
  stage(shroom: Mushroom): number {
    const age = this.clock.time - shroom.bornAt;
    const [small, medium] = PILZ_RULES.growS;
    return age < small ? 0 : age < small + medium ? 1 : 2;
  }

  /** A: den nächsten Pilz in Reichweite pflücken oder einen Fliegenpilz antreten. */
  pick(slot: Slot): PilzEvent | null {
    const who = this.picker(slot);
    const now = this.clock.time;
    if (!who || this.finished || now < who.busyUntil || isStunned(who, now)) return null;
    const shroom = nearestWithin(this.shrooms, who, PILZ_RULES.reach, (s) => !s.lit);
    who.busyUntil = now + (shroom ? PILZ_RULES.pickS : PILZ_RULES.missS);
    if (!shroom) return { type: 'miss' };
    if (shroom.toadstool) {
      this.light(shroom);
      this.tally.count(slot, 'tritt');
      return { type: 'kick', shroom };
    }
    const stage = this.stage(shroom);
    const points = PILZ_RULES.points[stage] ?? 1;
    if (stage === 2) this.tally.count(slot, 'gross');
    this.board.add(slot, points);
    this.remove(shroom);
    return { type: 'pick', slot, shroom, points };
  }

  step(dt: number): PilzEvent[] {
    if (this.finished) return [];
    const { clock } = this;
    const events: PilzEvent[] = [];
    if (clock.tick(dt).finaleStarted) events.push({ type: 'finale' });
    const now = clock.time;
    for (let n = this.spawner.poll(now, clock.finale, clock.limitS); n > 0; n--) this.sprout(now);
    for (const who of this.pickers) {
      if (now >= who.busyUntil) stepWalker(who, dt, now, WALK, MOSS);
    }
    resolveBumps(this.pickers, now, BUMP, MOSS);
    for (const shroom of [...this.shrooms]) {
      if (shroom.lit || now < shroom.burstAt) continue;
      if (shroom.toadstool) this.light(shroom);
      else this.remove(shroom);
      events.push({ type: shroom.toadstool ? 'kick' : 'burst', shroom });
    }
    for (const change of this.clouds.update(now)) {
      const { x, z } = change.hazard.shape;
      if (change.type === 'active') this.shrooms.splice(this.litAt(x, z), 1);
      events.push({ type: 'cloud', change });
    }
    for (const who of this.pickers) {
      if (now < who.stunUntil + 1 || this.clouds.activeAt(who).length === 0) continue;
      stunWalker(who, now, PILZ_RULES.sneezeS);
      this.tally.count(who.slot, 'niesen');
      events.push({ type: 'sneeze', who });
    }
    return events;
  }

  private litAt(x: number, z: number): number {
    return this.shrooms.findIndex((shroom) => shroom.lit && shroom.x === x && shroom.z === z);
  }

  private light(shroom: Mushroom): void {
    shroom.lit = true;
    const { cloudRadius, fuseS, cloudS } = PILZ_RULES;
    const shape = { kind: 'circle', x: shroom.x, z: shroom.z, radius: cloudRadius } as const;
    this.clouds.add('sporen', shape, this.clock.time, fuseS, cloudS);
  }

  private remove(shroom: Mushroom): void {
    this.shrooms.splice(this.shrooms.indexOf(shroom), 1);
  }

  private sprout(now: number): void {
    const next = () => this.rng.next();
    const toadstool = next() < PILZ_RULES.toadstoolChance;
    const [min, max] = PILZ_RULES.ripeS;
    const growS = PILZ_RULES.growS[0] + PILZ_RULES.growS[1];
    const burstAt = now + growS + min + next() * (max - min);
    // Ein paar Versuche für einen freien Fleck; ist es zu eng, wächst diesmal nichts.
    for (let tries = 0; tries < 6; tries++) {
      const at = randomInBounds(next, MOSS, 0.5);
      if (nearestWithin(this.shrooms, at, PILZ_RULES.minGap)) continue;
      this.shrooms.push({ id: this.nextId++, ...at, toadstool, bornAt: now, burstAt, lit: false });
      return;
    }
  }
}
