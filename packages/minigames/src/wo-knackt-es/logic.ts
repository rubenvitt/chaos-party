/**
 * Logik von Wo knackt es? (rein, MG-146): Von einer unsichtbaren Stelle läuft eine Welle durch den
 * Wald, die Farne zucken, wenn sie vorbeikommt. In der Nähe der Stelle zuckt nichts, sonst wäre es
 * zu leicht. Ab der dritten Runde folgt von anderswo ein schwächeres Echo.
 */
import {
  createAim,
  MatchRules,
  RecallRounds,
  setAimStick,
  stepAim,
  type AimState,
  type HighlightRule,
  type RecallPhase,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

/** Wer da im Unterholz saß. */
export const CULPRITS = [
  { id: 'igel', text: 'Der Igel war es!' },
  { id: 'fuchs', text: 'Der Fuchs war es!' },
  { id: 'eule', text: 'Die Eule war es!' },
  { id: 'frosch', text: 'Der Frosch war es!' },
] as const;

export const KNACK_RULES = {
  rounds: 6,
  showS: 0.4,
  askS: 6.4,
  solveS: 2.4,
  half: { x: 7.4, z: 5 },
  /** Farne im Raster mit etwas Unordnung. */
  columns: 11,
  rows: 7,
  /** Tempo der Welle (m/s) und Abstand zweier Knacker (s). */
  wave: 5.2,
  repeatS: 2.1,
  /** Bis zu diesem Abstand bleibt es still (m), dahinter zuckt nur ein Teil der Farne. */
  quiet: 2.3,
  share: [0.75, 0.42],
  /** So lange zuckt ein Farn (s). */
  twitchS: 0.42,
  echoFrom: 2,
  echoDelayS: 0.95,
  speed: 6.2,
  /** Punkte genau auf der Stelle und Abzug je Meter. */
  points: 10,
  perMeter: 2.6,
  closest: 3,
  doubleFrom: 4,
} as const;
const R = KNACK_RULES;

export interface Fern {
  readonly x: number;
  readonly z: number;
  /** Zuckt er in dieser Runde bei der Welle bzw. beim Echo mit? */
  hears: boolean;
  echoes: boolean;
}

/** Lampe eines Spielers; `y` des Zielpunkts ist die Tiefe z auf dem Waldboden. */
export interface Lamp extends AimState {
  gain: number;
  off: number;
}

export type KnackEvent =
  | { readonly type: 'phase'; readonly phase: RecallPhase }
  | { readonly type: 'crack' | 'echo' }
  | { readonly type: 'result'; readonly lamp: Lamp };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'ohr', min: 2, text: (name) => `${name} hat Ohren wie ein Luchs.` },
  { kind: 'top', stat: 'echo', min: 2, text: (name, n) => `${name} läuft ${n}× dem Echo nach.` },
  { kind: 'top', stat: 'taub', min: 3, text: (name) => `${name} leuchtet im falschen Wald.` },
];

export class KnackLogic extends MatchRules<'ohr' | 'echo' | 'taub'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly lamps: Lamp[];
  readonly ferns: Fern[];
  readonly rounds = new RecallRounds({
    rounds: R.rounds,
    leadS: 0.3,
    showS: (round) => this.hide(round),
    askS: () => R.askS,
    solveS: R.solveS,
  });
  /** Wo es wirklich knackt, und wer dort sitzt. */
  origin = { x: 0, z: 0 };
  culprit = 0;
  echo: { readonly x: number; readonly z: number } | null = null;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.lamps = slots.map((slot, index) => {
      const x = (index - (slots.length - 1) / 2) * 1.6;
      return { ...createAim(slot, x, 0), gain: 0, off: 0 };
    });
    const { columns, half, rows } = R;
    this.ferns = Array.from({ length: columns * rows }, (_, n) => ({
      x: ((n % columns) / (columns - 1) - 0.5) * 2 * half.x + (rng.next() - 0.5) * 0.8,
      z: (Math.floor(n / columns) / (rows - 1) - 0.5) * 2 * half.z + (rng.next() - 0.5) * 0.8,
      hears: false,
      echoes: false,
    }));
  }

  override get finished(): boolean {
    return this.rounds.phase === 'ende' || super.finished;
  }

  get factor(): number {
    return this.rounds.round >= R.doubleFrom ? 2 : 1;
  }

  lamp(slot: Slot): Lamp | undefined {
    return this.lamps.find((lamp) => lamp.slot === slot);
  }

  setStick(slot: Slot, x: number, y: number): void {
    const lamp = this.lamp(slot);
    if (lamp) setAimStick(lamp, x, y);
  }

  /** So viele Wellen sind in dieser Runde schon ganz durchgelaufen. */
  get heard(): number {
    return Math.floor(this.rounds.since(this.clock.time) / R.repeatS);
  }

  /** Wie stark ein Farn gerade zuckt: 1 bei der Welle, schwächer beim Echo, sonst 0. */
  twitch(fern: Fern): number {
    if (this.rounds.phase !== 'fragen') return 0;
    const t = this.rounds.since(this.clock.time) % R.repeatS;
    const pulse = (from: { x: number; z: number }, startS: number) => {
      const passed = t - startS - Math.hypot(fern.x - from.x, fern.z - from.z) / R.wave;
      return passed > 0 && passed < R.twitchS ? Math.sin((passed / R.twitchS) * Math.PI) : 0;
    };
    const real = fern.hears ? pulse(this.origin, 0) : 0;
    const fake = fern.echoes && this.echo ? pulse(this.echo, R.echoDelayS) * 0.45 : 0;
    return Math.max(real, fake);
  }

  step(dt: number): KnackEvent[] {
    if (this.finished) return [];
    const before = this.beat();
    this.clock.tick(dt);
    const events: KnackEvent[] = [];
    const phase = this.rounds.poll(this.clock.time);
    if (phase) events.push({ type: 'phase', phase });
    if (phase === 'loesen') events.push(...this.solve());
    const beat = this.beat();
    if (this.rounds.phase === 'fragen' && beat !== before) {
      const echo = beat % 2 === 1;
      if (!echo) events.push({ type: 'crack' });
      else if (this.echo) events.push({ type: 'echo' });
    }
    if (this.rounds.phase === 'loesen') return events;
    const box = { minX: -R.half.x, maxX: R.half.x, minY: -R.half.z, maxY: R.half.z };
    for (const lamp of this.lamps) stepAim(lamp, dt, R.speed, box);
    return events;
  }

  /** Gerade Zahl = Knacken, ungerade = Echo. */
  private beat(): number {
    if (this.rounds.phase !== 'fragen') return -1;
    const since = this.rounds.since(this.clock.time);
    return Math.floor(since / R.repeatS) * 2 + (since % R.repeatS >= R.echoDelayS ? 1 : 0);
  }

  private hide(round: number): number {
    const { rng } = this;
    const last = this.origin;
    const spot = () => ({
      x: (rng.next() * 2 - 1) * (R.half.x - 0.8),
      z: (rng.next() * 2 - 1) * (R.half.z - 0.6),
    });
    const farFrom = (from: { x: number; z: number }, min: number) => {
      let at = spot();
      for (let tries = 0; tries < 20 && Math.hypot(at.x - from.x, at.z - from.z) < min; tries++) {
        at = spot();
      }
      return at;
    };
    this.origin = farFrom(last, 3);
    this.echo = round >= R.echoFrom ? farFrom(this.origin, 5) : null;
    this.culprit = (this.culprit + 1 + Math.floor(rng.next() * 3)) % CULPRITS.length;
    const share = R.share[0] + (R.share[1] - R.share[0]) * (round / (R.rounds - 1));
    for (const fern of this.ferns) {
      const gap = (at: { x: number; z: number }) => Math.hypot(fern.x - at.x, fern.z - at.z);
      fern.hears = gap(this.origin) > R.quiet && rng.next() < share;
      fern.echoes = this.echo !== null && gap(this.echo) > R.quiet && rng.next() < share * 0.8;
    }
    for (const lamp of this.lamps) Object.assign(lamp, { gain: 0, off: 0 });
    return R.showS;
  }

  private solve(): KnackEvent[] {
    const { echo, origin } = this;
    for (const lamp of this.lamps) lamp.off = Math.hypot(lamp.x - origin.x, lamp.y - origin.z);
    const best = Math.min(...this.lamps.map(({ off }) => off));
    return this.lamps.map((lamp) => {
      const near = Math.max(0, Math.round(R.points - lamp.off * R.perMeter));
      lamp.gain = (near + (near > 0 && lamp.off === best ? R.closest : 0)) * this.factor;
      this.board.add(lamp.slot, lamp.gain);
      if (lamp.off < 0.8) this.tally.count(lamp.slot, 'ohr');
      if (near === 0) this.tally.count(lamp.slot, 'taub');
      if (echo && Math.hypot(lamp.x - echo.x, lamp.y - echo.z) < 1.8) {
        this.tally.count(lamp.slot, 'echo');
      }
      return { type: 'result', lamp };
    });
  }
}
