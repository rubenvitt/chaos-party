/**
 * Logik von Krebsgang (rein, MG-089): Pendellauf zwischen zwei Sandburgen. Der Stick dreht den
 * Krebs, gelaufen wird quer dazu (90° nach rechts versetzt). Wellen laufen von links oder rechts
 * über den Strand: Wer gräbt, bleibt fast liegen, wer läuft, wird mitgespült.
 */
import {
  gapToLead,
  headingOf,
  pushOutOf,
  RaceRules,
  type HighlightRule,
  type Point,
  type Racer,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const KREBS_RULES = {
  halfX: 8,
  halfZ: 4.4,
  /** Hier zählt eine Sandburg als erreicht (|x|). */
  goalX: 6.9,
  legs: 14,
  /** An der Burg winkt der Krebs kurz, erst dann geht es zurück. */
  cheerS: 0.4,
  /** Eine Strecke von Burg zu Burg in Metern (für die Wertung). */
  legM: 14,
  speed: 4.8,
  /** Der Krebs folgt dem Stick träge (1/s). */
  grip: 9,
  rocks: 7,
  rockGap: 0.95,
  body: 0.45,
  wave: { everyS: [3.6, 5.4], warnS: 1.3, speed: 11, wash: 5.5, dug: 0.35, washS: 0.7 },
  hurry: { per: 0.004, max: 0.14 },
} as const;

const R = KREBS_RULES;

export interface Crab extends Racer {
  x: number;
  z: number;
  vx: number;
  vz: number;
  heading: number;
  stick: { x: number; y: number };
  legs: number;
  digging: boolean;
  cheerUntil: number;
  /** Wird gerade gespült: Tempo und Ende. */
  wash: number;
  washUntil: number;
}

export interface Wave {
  readonly id: number;
  /** Laufrichtung: 1 nach rechts, −1 nach links. */
  readonly way: 1 | -1;
  readonly at: number;
}

export type KrebsEvent =
  | { readonly type: 'warn' | 'wave'; readonly wave: Wave }
  | { readonly type: 'washed' | 'dug' | 'castle' | 'finish'; readonly slot: Slot };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'gespuelt', min: 3, text: (n, c) => `${n} wird ${c}× weggespült.` },
  {
    kind: 'top',
    stat: 'gegraben',
    min: 3,
    text: (n, c) => `${n} gräbt sich ${c}× rechtzeitig ein.`,
  },
];

export class KrebsLogic extends RaceRules<'gespuelt' | 'gegraben'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly course = R.legs * R.legM;
  readonly crabs: Crab[];
  readonly rocks: Point[] = [];
  wave: Wave | null = null;
  private nextWave = 4;
  private count = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    // Steine auf Spalten verteilt, neben jedem ist Platz.
    for (let n = 0; n < R.rocks; n++) {
      const x = -4.8 + (n * 9.6) / (R.rocks - 1);
      const z = (rng.next() * 2 - 1) * R.halfZ;
      // Dicht am Rand rückt der Stein ganz hinein, sonst bliebe dort eine Falle.
      this.rocks.push({ x, z: Math.abs(z) > 2.7 ? Math.sign(z) * R.halfZ : z });
    }
    this.crabs = slots.map((slot, index) => ({
      ...{ slot, distance: 0, x: -R.goalX, z: (index - (slots.length - 1) / 2) * 2 },
      ...{ vx: 0, vz: 0, heading: 0, stick: { x: 0, y: 0 }, legs: 0 },
      ...{ digging: true, cheerUntil: 0, wash: 0, washUntil: 0 },
    }));
  }

  crab(slot: Slot): Crab | undefined {
    return this.crabs.find((crab) => crab.slot === slot);
  }

  steer(slot: Slot, x: number, y: number): void {
    const crab = this.crab(slot);
    if (crab) crab.stick = { x, y };
  }

  /** In welche Richtung es gerade geht: 1 = zur rechten Burg. */
  way({ legs }: Pick<Crab, 'legs'>): 1 | -1 {
    return legs % 2 === 0 ? 1 : -1;
  }

  /** Wo die Wellenfront gerade steht, `null` = noch nicht da. */
  frontAt(): number | null {
    const { wave } = this;
    if (!wave || this.clock.time < wave.at) return null;
    return wave.way * (-R.halfX - 1 + (this.clock.time - wave.at) * R.wave.speed);
  }

  step(dt: number): KrebsEvent[] {
    if (this.finished) return [];
    const events: KrebsEvent[] = [];
    const before = this.frontAt();
    this.clock.tick(dt);
    this.stepWave(before, events);
    for (const crab of this.crabs) this.scuttle(crab, dt, events);
    this.jostle();
    for (const crab of this.crabs) {
      const along = (crab.x * this.way(crab) + R.goalX) / (2 * R.goalX);
      crab.distance = (crab.legs + Math.max(0, Math.min(1, along))) * R.legM;
    }
    const winner = this.settle(this.crabs);
    if (winner !== null) events.push({ type: 'finish', slot: winner });
    return events;
  }

  private scuttle(crab: Crab, dt: number, events: KrebsEvent[]): void {
    const now = this.clock.time;
    const stick = now < crab.cheerUntil ? { x: 0, y: 0 } : crab.stick;
    crab.digging = Math.hypot(stick.x, stick.y) < 0.2;
    const hurry = Math.min(R.hurry.max, gapToLead(crab, this.crabs) * R.hurry.per);
    const speed = R.speed * (1 + hurry);
    const follow = Math.min(1, R.grip * dt);
    // Quer zur Blickrichtung: Stick hoch läuft nach rechts, Stick rechts nach unten.
    crab.vx += (stick.y * speed - crab.vx) * follow;
    crab.vz += (-stick.x * speed - crab.vz) * follow;
    if (!crab.digging) crab.heading = headingOf(stick.x, stick.y);
    const wash = now < crab.washUntil ? crab.wash : 0;
    crab.x = Math.max(-R.halfX, Math.min(R.halfX, crab.x + (crab.vx + wash) * dt));
    crab.z = Math.max(-R.halfZ, Math.min(R.halfZ, crab.z + crab.vz * dt));
    pushOutOf(crab, this.rocks, R.rockGap);
    if (crab.x * this.way(crab) < R.goalX) return;
    crab.legs++;
    crab.cheerUntil = now + R.cheerS;
    events.push({ type: 'castle', slot: crab.slot });
  }

  private stepWave(before: number | null, events: KrebsEvent[]): void {
    const { wave: rules } = R;
    const now = this.clock.time;
    if (!this.wave && now >= this.nextWave) {
      const way = this.rng.next() < 0.5 ? 1 : -1;
      this.wave = { id: this.count++, way, at: now + rules.warnS };
      events.push({ type: 'warn', wave: this.wave });
    }
    const front = this.frontAt();
    const { wave } = this;
    if (!wave || front === null) return;
    if (before === null) events.push({ type: 'wave', wave });
    const from = before ?? -wave.way * (R.halfX + 1);
    for (const crab of this.crabs) {
      if ((crab.x - from) * wave.way < 0 || (crab.x - front) * wave.way >= 0) continue;
      const { slot, digging } = crab;
      crab.wash = (wave.way * (digging ? rules.dug : rules.wash)) / rules.washS;
      crab.washUntil = now + rules.washS;
      this.tally.count(slot, digging ? 'gegraben' : 'gespuelt');
      events.push({ type: digging ? 'dug' : 'washed', slot });
    }
    if (front * wave.way < R.halfX + 1) return;
    this.wave = null;
    const [low, high] = rules.everyS;
    this.nextWave = now + low - rules.warnS + this.rng.next() * (high - low);
  }

  private jostle(): void {
    this.crabs.forEach((a, index) => {
      for (const b of this.crabs.slice(index + 1)) {
        const [dx, dz] = [b.x - a.x, b.z - a.z];
        const gap = Math.hypot(dx, dz) || 0.01;
        const push = (2 * R.body - gap) / 2;
        if (push <= 0) continue;
        // Entgegenkommende weichen seitlich aus, sonst stünden sie Schere an Schere.
        const side = (dz || a.slot - b.slot) < 0 ? -1 : 1;
        a.x -= (dx / gap) * push * 0.4;
        b.x += (dx / gap) * push * 0.4;
        a.z = Math.max(-R.halfZ, Math.min(R.halfZ, a.z - side * push));
        b.z = Math.max(-R.halfZ, Math.min(R.halfZ, b.z + side * push));
      }
    });
  }
}
