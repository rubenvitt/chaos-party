/**
 * Logik von Badewannen-Wellen (rein, MG-030): Enten und Schwimmringe treiben träge. Eine Welle
 * läuft als Ring nach außen; was sie überrollt, wird weggeschoben, Enten nehmen die Farbe an.
 * Runden: ruhig → der Stöpsel gluckert (Ankündigung) → Strudel. Danach zählt jede gefärbte Ente,
 * die noch schwimmt, für ihre Farbe; verschluckte kommen farblos am Rand zurück.
 */
import {
  MatchRules,
  bouncePucks,
  clampToRect,
  comeBack,
  createShover,
  distance,
  fallOut,
  isOut,
  isSafe,
  polar,
  returners,
  setWalkerStick,
  shove,
  steeringDeltaV,
  type HighlightRule,
  type Point,
  type Puck,
  type Shover,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const WANNE_RULES = {
  halfX: 6.8,
  halfZ: 4.2,
  ducks: 9,
  paddle: { maxSpeed: 3.5, responsiveness: 2.6, maxAcceleration: 9 },
  duckDrag: 0.9,
  duckRadius: 0.42,
  ringRadius: 0.62,
  splash: { airS: 0.4, apex: 1.1, restS: 0.5 },
  /** Je länger man nicht geklatscht hat, desto größer die Welle (voll nach `swellS`). */
  swellS: 3,
  wave: { speed: 6.5, small: 1.1, big: 3.7, push: 5.2, minPush: 1.4 },
  /** Runde: ruhig, Ankündigung, Strudel; die letzte zählt doppelt. */
  calmS: 5.6,
  gurgleS: 1.3,
  whirlS: 3.2,
  whirl: { pull: 4.6, spin: 3, reach: 5.6 },
  drain: 0.75,
  duckPoints: 1,
  sunkPoints: 2,
  pushPoints: 2,
  creditS: 2.5,
  outS: 1.8,
  graceS: 1,
} as const;

const ROUND_S = WANNE_RULES.calmS + WANNE_RULES.gurgleS + WANNE_RULES.whirlS;

export interface Bather extends Shover {
  /** Aufschlag des laufenden Bauchklatschers (`null` = schwimmt) und wann der nächste geht. */
  splashAt: number | null;
  splashReadyAt: number;
  lastSplashAt: number;
}

export interface Duck extends Puck {
  readonly id: number;
  owner: Slot | null;
  /** Vom Strudel verschluckt, kommt nach der Runde zurück. */
  sunk: boolean;
}

export interface Wave extends Point {
  readonly id: number;
  readonly by: Slot;
  readonly bornAt: number;
  /** So weit läuft sie. */
  readonly reach: number;
  /** Was diese Welle schon überrollt hat. */
  readonly done: Set<Bather | Duck>;
}

export type WannePhase = 'calm' | 'gurgle' | 'whirl';

export type WanneEvent =
  | { readonly type: 'jump' }
  | { readonly type: 'phase'; readonly phase: WannePhase }
  | { readonly type: 'wave' | 'wave-gone'; readonly wave: Wave }
  | { readonly type: 'dye' | 'sunk'; readonly duck: Duck }
  | { readonly type: 'count'; readonly saved: readonly Duck[] }
  | { readonly type: 'fall' | 'back'; readonly who: Bather };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'ente', min: 4, text: (name, n) => `${name} rettet ${n} Enten.` },
  { kind: 'top', stat: 'strudel', text: (name) => `${name} verschwindet gluckernd im Abfluss.` },
  { kind: 'top', stat: 'schubs', text: (name) => `${name} spült andere in den Strudel.` },
  {
    kind: 'top',
    stat: 'klatscher',
    min: 8,
    text: (name, n) => `${name} klatscht ${n}× ins Wasser.`,
  },
];

export class WannenLogic extends MatchRules<'ente' | 'strudel' | 'schubs' | 'klatscher'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly bathers: Bather[];
  readonly ducks: Duck[];
  readonly waves: Wave[] = [];
  phase: WannePhase = 'calm';
  round = 0;
  private nextId = 1;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.bathers = slots.map((slot, index) => {
      const { x, z } = polar(((index + 0.5) / slots.length) * Math.PI * 2, 3);
      const body = createShover(slot, x * 1.4, z, Math.atan2(-x, -z));
      return { ...body, splashAt: null, splashReadyAt: 0.3, lastSplashAt: 0 };
    });
    this.ducks = Array.from({ length: WANNE_RULES.ducks }, (_, id) => {
      const at = polar((id / WANNE_RULES.ducks) * Math.PI * 2 + rng.next() * 0.4, 1.7);
      const x = at.x * (id % 2 ? 1.9 : 1);
      return { id, x, z: at.z * (id % 2 ? 1.4 : 0.9), vx: 0, vz: 0, owner: null, sunk: false };
    });
  }

  bather(slot: Slot): Bather | undefined {
    return this.bathers.find((who) => who.slot === slot);
  }

  /** Letzte Runde: Enten zählen doppelt. */
  get last(): boolean {
    return (this.round + 2) * ROUND_S > this.clock.limitS;
  }

  /** Reichweite, die ein Klatscher jetzt hätte. */
  reach(who: Bather): number {
    const { swellS, wave } = WANNE_RULES;
    const swell = Math.min(1, (this.clock.time - who.lastSplashAt) / swellS);
    return wave.small + (wave.big - wave.small) * swell;
  }

  waveRadius(wave: Wave): number {
    return (this.clock.time - wave.bornAt) * WANNE_RULES.wave.speed;
  }

  /** Höhe beim Bauchklatscher. */
  height(who: Bather): number {
    if (who.splashAt === null) return 0;
    const { airS, apex } = WANNE_RULES.splash;
    const p = 1 - (who.splashAt - this.clock.time) / airS;
    return 4 * apex * Math.max(0, p * (1 - p));
  }

  setStick(slot: Slot, x: number, y: number): void {
    const who = this.bather(slot);
    if (who) setWalkerStick(who, x, y);
  }

  splash(slot: Slot): WanneEvent | null {
    const who = this.bather(slot);
    const now = this.clock.time;
    if (!who || isOut(who) || who.splashAt !== null || now < who.splashReadyAt) return null;
    who.splashAt = now + WANNE_RULES.splash.airS;
    who.splashReadyAt = who.splashAt + WANNE_RULES.splash.restS;
    this.tally.count(slot, 'klatscher');
    return { type: 'jump' };
  }

  step(dt: number): WanneEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: WanneEvent[] = [];
    this.advance(now, events);
    for (const who of this.bathers) {
      if (who.splashAt === null || now < who.splashAt || isOut(who)) continue;
      const from = { by: who.slot, x: who.x, z: who.z, reach: this.reach(who) };
      const done = new Set<Bather | Duck>([who]);
      const wave = { id: this.nextId++, bornAt: now, done, ...from };
      Object.assign(who, { splashAt: null, lastSplashAt: now });
      this.waves.push(wave);
      events.push({ type: 'wave', wave });
    }
    for (const wave of [...this.waves]) this.spread(wave, now, events);
    this.float(dt);
    if (this.phase === 'whirl') this.swallow(now, events);
    for (const who of returners(this.bathers, now)) {
      const side = polar(this.rng.next() * Math.PI * 2, 1);
      comeBack(who, { x: side.x * 5, z: side.z * 3 }, now, WANNE_RULES.graceS);
      events.push({ type: 'back', who });
    }
    return events;
  }

  private advance(now: number, events: WanneEvent[]): void {
    const { calmS, gurgleS } = WANNE_RULES;
    const round = Math.floor(now / ROUND_S);
    const t = now - round * ROUND_S;
    const phase = t < calmS ? 'calm' : t < calmS + gurgleS ? 'gurgle' : 'whirl';
    if (phase === this.phase) return;
    if (this.phase === 'whirl') this.count(events);
    this.phase = phase;
    this.round = round;
    events.push({ type: 'phase', phase });
  }

  /** Strudel vorbei: übrige Enten zählen, verschluckte tauchen farblos am Rand auf. */
  private count(events: WanneEvent[]): void {
    const saved = this.ducks.filter((duck) => !duck.sunk && duck.owner !== null);
    const worth = WANNE_RULES.duckPoints * (this.last ? 2 : 1);
    for (const { owner } of saved) {
      if (owner === null) continue;
      this.board.add(owner, worth);
      this.tally.count(owner, 'ente');
    }
    events.push({ type: 'count', saved });
    const { halfX, halfZ } = WANNE_RULES;
    for (const duck of this.ducks) {
      if (!duck.sunk) continue;
      const at = polar(this.rng.next() * Math.PI * 2, 1);
      Object.assign(duck, { x: at.x * (halfX - 1), z: at.z * (halfZ - 0.8), vx: 0, vz: 0 });
      Object.assign(duck, { owner: null, sunk: false });
    }
  }

  private spread(wave: Wave, now: number, events: WanneEvent[]): void {
    const { big, push, minPush } = WANNE_RULES.wave;
    const { reach } = wave;
    const front = this.waveRadius(wave);
    const peak = minPush + ((push - minPush) * reach) / big;
    const strength = (gap: number) => minPush + (peak - minPush) * Math.max(0, 1 - gap / reach);
    for (const duck of this.ducks) {
      const gap = distance(duck, wave);
      if (duck.sunk || gap > Math.min(front, reach) || wave.done.has(duck)) continue;
      wave.done.add(duck);
      const scale = strength(gap) / Math.max(gap, 0.05);
      duck.vx += (duck.x - wave.x) * scale;
      duck.vz += (duck.z - wave.z) * scale;
      if (duck.owner !== wave.by) {
        duck.owner = wave.by;
        events.push({ type: 'dye', duck });
      }
    }
    for (const who of this.bathers) {
      const gap = distance(who, wave);
      if (isOut(who) || gap > Math.min(front, reach) || wave.done.has(who)) continue;
      wave.done.add(who);
      if (isSafe(who, now) || who.splashAt !== null) continue;
      shove(who, who.x - wave.x, who.z - wave.z, strength(gap), wave.by, now);
    }
    if (front < reach) return;
    this.waves.splice(this.waves.indexOf(wave), 1);
    events.push({ type: 'wave-gone', wave });
  }

  private float(dt: number): void {
    const { paddle, duckDrag, duckRadius, ringRadius } = WANNE_RULES;
    const swimmers = this.bathers.filter((who) => !isOut(who));
    const ducks = this.ducks.filter((duck) => !duck.sunk);
    for (const who of swimmers) {
      const stick = { x: who.stickX, y: who.stickY };
      const delta = steeringDeltaV({ x: who.vx, z: who.vz }, stick, dt, paddle);
      who.vx += delta.x;
      who.vz += delta.z;
      if (Math.hypot(stick.x, stick.y) > 0.2) who.heading = Math.atan2(stick.x, stick.y);
    }
    const drag = Math.exp(-duckDrag * dt);
    for (const duck of ducks) {
      duck.vx *= drag;
      duck.vz *= drag;
    }
    for (const thing of [...swimmers, ...ducks]) {
      const flow = this.flow(thing);
      thing.x += (thing.vx + flow.x) * dt;
      thing.z += (thing.vz + flow.z) * dt;
      this.bounceOff(thing);
    }
    const things: Puck[] = [...swimmers, ...ducks];
    bouncePucks(things, duckRadius + ringRadius * 0.8, 0.5);
    bouncePucks(swimmers, ringRadius * 2, 0.6);
  }

  /** Strömung des Strudels an einer Stelle: zur Mitte und im Kreis, innen am stärksten. */
  private flow(at: Point): { x: number; z: number } {
    if (this.phase !== 'whirl') return { x: 0, z: 0 };
    const { pull, spin, reach } = WANNE_RULES.whirl;
    const r = Math.max(0.3, Math.hypot(at.x, at.z));
    const force = Math.max(0, 1 - r / reach);
    const [nx, nz] = [at.x / r, at.z / r];
    return {
      x: (-nx * pull + nz * spin) * force,
      z: (-nz * pull - nx * spin) * force,
    };
  }

  private bounceOff(thing: Puck): void {
    const inside = clampToRect(
      thing.x,
      thing.z,
      WANNE_RULES.halfX - WANNE_RULES.duckRadius,
      WANNE_RULES.halfZ - WANNE_RULES.duckRadius,
    );
    if (inside.x !== thing.x) thing.vx *= -0.5;
    if (inside.z !== thing.z) thing.vz *= -0.5;
    Object.assign(thing, inside);
  }

  private swallow(now: number, events: WanneEvent[]): void {
    const { drain, outS, creditS, sunkPoints, pushPoints } = WANNE_RULES;
    for (const duck of this.ducks) {
      if (duck.sunk || Math.hypot(duck.x, duck.z) > drain) continue;
      duck.sunk = true;
      events.push({ type: 'sunk', duck });
    }
    for (const who of this.bathers) {
      if (isOut(who) || Math.hypot(who.x, who.z) > drain || who.splashAt !== null) continue;
      const by = fallOut(who, now, outS, creditS);
      this.board.add(who.slot, -sunkPoints);
      this.tally.count(who.slot, 'strudel');
      if (by !== null) {
        this.board.add(by, pushPoints);
        this.tally.count(by, 'schubs');
      }
      events.push({ type: 'fall', who });
    }
  }
}
