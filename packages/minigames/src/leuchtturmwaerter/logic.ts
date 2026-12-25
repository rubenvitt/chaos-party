/**
 * Logik vom Leuchtturmwärter (rein, MG-165): Enten schwimmen vom Ufer zur Insel, der Wärter dreht
 * den Lichtkegel. Wer sich im Licht bewegt, wird ertappt und treibt zurück ans Ufer. Wer stillhält,
 * bleibt unerkannt, den schieben aber die Wellen. Alle paar Sekunden setzt die Lampe kurz aus.
 */
import {
  clampToBounds,
  createWalker,
  isMoving,
  polar,
  resolveBumps,
  setWalkerStick,
  SoloRules,
  type Bounds,
  type HighlightRule,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const LIGHT_RULES = {
  /** Ufer (Start) und Insel (Ziel). */
  shore: 5.8,
  island: 1.5,
  duck: [1.5, 1.32, 1.02],
  /** Wellen schieben Stillhaltende zum Ufer. */
  drift: 0.32,
  /** Drehtempo der Lampe (Radiant je s) und halber Winkel des Kegels. */
  turn: [1.8, 2.3, 3.1],
  half: 0.32,
  /** So lange darf man sich im Licht noch bewegen. */
  graceS: 0.3,
  caughtS: 1.1,
  /** Lampe: brennt, setzt dann aus (vorher flackert sie). */
  onS: [3.4, 4.6, 5],
  offS: [2, 1.2, 1],
  flickerS: 0.8,
  home: [3, 3, 3],
  caught: [2, 2, 2],
} as const;

const SEA: Bounds = { kind: 'circle', radius: LIGHT_RULES.shore };

export interface Duck extends WalkerState {
  readonly slot: Slot;
  /** So lange schon in Bewegung im Licht, s. */
  exposed: number;
  lit: boolean;
  /** Treibt zurück bis … */
  sweptUntil: number;
  fromX: number;
  fromZ: number;
  toAngle: number;
}

export type LightEvent =
  | { readonly type: 'caught' | 'home'; readonly who: Duck; readonly points: number }
  | { readonly type: 'off' | 'on' | 'flicker' };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'ertappt', min: 3, text: (name, n) => `${name} ertappt ${n} Enten.` },
  {
    kind: 'top',
    stat: 'daheim',
    min: 2,
    text: (name, n) => `${name} schwimmt ${n}× heimlich an Land.`,
  },
  {
    kind: 'top',
    stat: 'geblendet',
    min: 3,
    text: (name, n) => `${name} steht ${n}× im Rampenlicht.`,
  },
];

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

export class LightLogic extends SoloRules<'ertappt' | 'daheim' | 'geblendet'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly ducks: readonly Duck[];
  readonly keeper = createWalker(0, 0);
  /** Richtung des Lichts (Winkel in x/z). */
  angle = -Math.PI / 2;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number, solo?: Slot) {
    super(slots, rng, timeLimitMs, solo);
    this.ducks = this.rest.map((slot, index) => {
      const angle = Math.PI * (0.25 + (index / this.rest.length) * 2);
      const { x, z } = polar(angle, LIGHT_RULES.shore);
      return {
        ...createWalker(x, z, Math.atan2(-x, -z)),
        ...{ slot, exposed: 0, lit: false, sweptUntil: 0, fromX: x, fromZ: z, toAngle: angle },
      };
    });
  }

  duck(slot: Slot): Duck | undefined {
    return this.ducks.find((duck) => duck.slot === slot);
  }

  private get phase(): number {
    return this.clock.time % (this.onS + this.perRival(LIGHT_RULES.offS));
  }

  private get onS(): number {
    return this.perRival(LIGHT_RULES.onS);
  }

  get isOn(): boolean {
    return this.phase < this.onS;
  }

  get isFlickering(): boolean {
    return this.isOn && this.phase > this.onS - LIGHT_RULES.flickerS;
  }

  isSwept(duck: Duck): boolean {
    return this.clock.time < duck.sweptUntil;
  }

  /** Winkel vom Licht zur Ente, −π … π. */
  off(duck: Duck): number {
    return wrap(Math.atan2(duck.z, duck.x) - this.angle);
  }

  setStick(slot: Slot, x: number, y: number): null {
    const who = slot === this.solo ? this.keeper : this.duck(slot);
    if (who) setWalkerStick(who, x, y);
    return null;
  }

  step(dt: number): LightEvent[] {
    if (this.finished) return [];
    const events: LightEvent[] = [];
    const [wasOn, wasFlickering] = [this.isOn, this.isFlickering];
    this.clock.tick(dt);
    if (wasOn !== this.isOn) events.push({ type: this.isOn ? 'on' : 'off' });
    else if (!wasFlickering && this.isFlickering) events.push({ type: 'flicker' });
    if (isMoving(this.keeper)) {
      const goal = Math.atan2(this.keeper.stickY, this.keeper.stickX);
      const reach = this.perRival(LIGHT_RULES.turn) * dt;
      this.angle = wrap(this.angle + Math.max(-reach, Math.min(reach, wrap(goal - this.angle))));
      this.keeper.heading = Math.atan2(Math.cos(this.angle), Math.sin(this.angle));
    }
    const swimming = this.ducks.filter((duck) => !this.isSwept(duck));
    for (const duck of this.ducks) this.swim(duck, dt, events);
    resolveBumps(swimming, 0, { bodyRadius: 0.4, knockback: 0, stunS: 0 }, SEA);
    return events;
  }

  private swim(duck: Duck, dt: number, events: LightEvent[]): void {
    const R = LIGHT_RULES;
    const now = this.clock.time;
    if (this.isSwept(duck)) {
      const share = 1 - (duck.sweptUntil - now) / R.caughtS;
      const to = polar(duck.toAngle, R.shore);
      duck.x = duck.fromX + (to.x - duck.fromX) * share;
      duck.z = duck.fromZ + (to.z - duck.fromZ) * share;
      duck.lit = false;
      return;
    }
    const out = Math.hypot(duck.x, duck.z) || 1;
    const moving = isMoving(duck);
    if (moving) {
      const speed = this.perRival(R.duck) * dt;
      duck.heading = Math.atan2(duck.stickX, duck.stickY);
      duck.x += duck.stickX * speed;
      duck.z += duck.stickY * speed;
      Object.assign(duck, clampToBounds(duck.x, duck.z, SEA));
    } else if (out < R.shore) {
      duck.x += (duck.x / out) * R.drift * dt;
      duck.z += (duck.z / out) * R.drift * dt;
    }
    duck.lit = this.isOn && Math.abs(this.off(duck)) < R.half;
    // Direkt am Ufer steht man noch im Schilf, dort zählt das Licht nicht.
    const open = out < R.shore - 0.45;
    if (duck.lit && moving && open) duck.exposed += dt;
    else duck.exposed = Math.max(0, duck.exposed - dt * 2);
    if (duck.exposed > R.graceS) {
      const points = this.perRival(R.caught);
      this.board.add(this.solo, points);
      this.tally.count(this.solo, 'ertappt');
      this.tally.count(duck.slot, 'geblendet');
      events.push({ type: 'caught', who: duck, points });
      this.toShore(duck, Math.atan2(duck.z, duck.x));
    } else if (out < R.island) {
      const points = this.perRival(R.home);
      this.board.add(duck.slot, points);
      this.tally.count(duck.slot, 'daheim');
      events.push({ type: 'home', who: duck, points });
      this.toShore(duck, this.rng.next() * Math.PI * 2);
    }
  }

  private toShore(duck: Duck, angle: number): void {
    duck.fromX = duck.x;
    duck.fromZ = duck.z;
    duck.toAngle = angle;
    duck.exposed = 0;
    duck.sweptUntil = this.clock.time + LIGHT_RULES.caughtS;
  }
}
