/**
 * Logik der Karottenstaffel (rein, MG-178): Auf jeder Bahn trägt eine Person die Karotte zur anderen,
 * dann läuft die weiter. A springt über Hürden und über den Hasen. Der Hase jagt nur auf einer Bahn;
 * wer am Rand wartet, lockt ihn mit einem Salatblatt zu den anderen. Jeder Biss kürzt die Karotte.
 */
import {
  hopHeight,
  isHopping,
  NO_HOP,
  otherSide,
  PairRules,
  tryHop,
  type Crews,
  type HighlightRule,
  type HopState,
  type Side,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const RELAY_RULES = {
  /** Halbe Bahnlänge zwischen den beiden Enden. */
  half: 6,
  lanes: [1.7, -1.7],
  speed: [4.1, 4.75, 4.3],
  /** Ohne Pause läuft es sich zäher (die andere Person ist eingenickt). */
  weary: 3.4,
  hopSlow: 0.75,
  hop: { airS: 0.55, restS: 0.3 },
  hurdles: [-2.4, 2.4],
  hurdleHalf: 0.28,
  tripS: 0.8,
  /** Läuft jemand so lange nicht los, übernimmt die andere Person. */
  napS: 1.8,
  /** Karotte: Stücke am Anfang, Punkte je Stück bei der Übergabe. */
  pieces: 3,
  piece: [1, 1, 1],
  /** Hase: Tempo, Abstand zum Schnappen, Ansage, Sprung, Pause danach. */
  hareSpeed: 5.2,
  snapAt: 1.35,
  windS: 0.42,
  snapS: 0.22,
  hareRestS: 1.1,
  /** Lockblatt: Pause je Person; von selbst wechselt der Hase nach dieser Zeit. */
  leafS: 5,
  boredS: 6.5,
  moveS: 0.7,
} as const;

export interface Relay {
  readonly side: Side;
  /** Wer gerade läuft. */
  runner: Slot;
  x: number;
  dir: 1 | -1;
  pieces: number;
  readonly hop: HopState;
  tripUntil: number;
  /** Umgeworfene Hürde; sie steht erst nach der Übergabe wieder. */
  fallen: number | null;
  /** Letzte Übergabe (Ansicht). */
  passedAt: number;
  idleSince: number;
}

export interface Hare {
  lane: Side;
  x: number;
  state: 'run' | 'wind' | 'snap' | 'rest' | 'move';
  until: number;
  facing: 1 | -1;
  arrived: number;
}

export type RelayEvent =
  | { readonly type: 'hop' | 'trip' | 'bite' | 'leap'; readonly team: Relay }
  | { readonly type: 'pass'; readonly team: Relay; readonly points: number }
  | { readonly type: 'leaf'; readonly slot: Slot; readonly lane: Side }
  | { readonly type: 'wind' };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'ganz', min: 3, text: (name, n) => `${name} übergibt ${n} ganze Karotten.` },
  {
    kind: 'top',
    stat: 'gelockt',
    min: 3,
    text: (name, n) => `${name} lockt den Hasen ${n}× rüber.`,
  },
  { kind: 'top', stat: 'gebissen', min: 4, text: (name, n) => `${name} füttert den Hasen ${n}×.` },
];

export class RelayLogic extends PairRules<'ganz' | 'gelockt' | 'gebissen'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly teams: readonly [Relay, Relay];
  readonly hare: Hare;
  private readonly sticks = new Map<Slot, number>();
  private readonly asleep = new Set<Slot>();
  private readonly leafAt = new Map<Slot, number>();

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number, crews?: Crews) {
    super(slots, rng, timeLimitMs, crews);
    const team = (side: Side): Relay => ({
      ...{ side, runner: this.crews[side][0] ?? 1, x: -RELAY_RULES.half, dir: 1 },
      ...{
        pieces: RELAY_RULES.pieces,
        hop: { ...NO_HOP },
        tripUntil: 0,
        fallen: null,
        passedAt: -9,
        idleSince: 0,
      },
    });
    this.teams = [team(0), team(1)];
    const lane: Side = rng.next() < 0.5 ? 0 : 1;
    this.hare = { lane, x: 3, state: 'rest', until: 2, facing: -1, arrived: 0 };
  }

  teamOf(slot: Slot): Relay {
    return this.teams[this.sideOf(slot)];
  }

  runs(slot: Slot): boolean {
    return this.teamOf(slot).runner === slot;
  }

  stickOf(slot: Slot): number {
    return this.sticks.get(slot) ?? 0;
  }

  /** Kann jemand gerade ein Blatt werfen? */
  leafReady(slot: Slot): boolean {
    return this.clock.time >= (this.leafAt.get(slot) ?? 0);
  }

  /** Wer am Rand wartet, schläft nicht; erst wer mit der Karotte stehen bleibt. */
  override awake(slot: Slot): boolean {
    return !this.asleep.has(slot);
  }

  setStick(slot: Slot, x: number): null {
    if (Math.abs(x) > 0.1) this.asleep.delete(slot);
    this.sticks.set(slot, Math.max(-1, Math.min(1, x)));
    return null;
  }

  press(slot: Slot): RelayEvent | null {
    const R = RELAY_RULES;
    const team = this.teamOf(slot);
    const now = this.clock.time;
    this.asleep.delete(slot);
    if (team.runner === slot) {
      if (now < team.tripUntil || !tryHop(team.hop, now, R.hop)) return null;
      return { type: 'hop', team };
    }
    if (!this.leafReady(slot) || this.hare.lane !== team.side || this.hare.state === 'move')
      return null;
    this.leafAt.set(slot, now + R.leafS);
    this.tally.count(slot, 'gelockt');
    this.lure(otherSide(team.side));
    return { type: 'leaf', slot, lane: otherSide(team.side) };
  }

  private lure(lane: Side): void {
    const { hare } = this;
    Object.assign(hare, { lane, state: 'move', until: this.clock.time + RELAY_RULES.moveS });
  }

  step(dt: number): RelayEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const events: RelayEvent[] = [];
    for (const team of this.teams) this.run(team, dt, events);
    this.hunt(dt, events);
    return events;
  }

  private run(team: Relay, dt: number, events: RelayEvent[]): void {
    const R = RELAY_RULES;
    const now = this.clock.time;
    // Schläft die laufende Person ein, holt sich die andere eine neue Karotte.
    const mate = this.partner(team.runner);
    if (Math.abs(this.stickOf(team.runner)) > 0.1) team.idleSince = now;
    if (mate !== null && this.awake(mate) && now > team.idleSince + R.napS) {
      this.asleep.add(team.runner);
      this.swap(team, mate);
    }
    if (now < team.tripUntil) return;
    const was = team.x;
    const weary = mate !== null && !this.awake(mate);
    const speed = weary ? R.weary : this.bySize(team.side, R.speed);
    const slow = isHopping(team.hop, now) ? R.hopSlow : 1;
    team.x += this.stickOf(team.runner) * speed * slow * dt;
    team.x = Math.max(-R.half, Math.min(R.half, team.x));
    if (!isHopping(team.hop, now)) {
      for (const at of R.hurdles) {
        const gap = Math.abs(team.x - at);
        if (at === team.fallen || gap >= R.hurdleHalf || gap >= Math.abs(was - at)) continue;
        team.x = at + Math.sign(was - at) * (R.hurdleHalf + 0.25);
        team.tripUntil = now + R.tripS;
        team.fallen = at;
        events.push({ type: 'trip', team });
        return;
      }
    }
    if (team.x * team.dir < R.half - 0.05) return;
    const points = team.pieces * this.bySize(team.side, R.piece);
    if (team.pieces === R.pieces) this.tally.count(team.runner, 'ganz');
    // Wer hinträgt, bekommt die Punkte; wer wartet, war fürs Locken da.
    this.credit(team.side, points);
    if (mate !== null && this.awake(mate)) team.runner = mate;
    this.turnRound(team);
    events.push({ type: 'pass', team, points });
  }

  private turnRound(team: Relay): void {
    team.dir = team.dir === 1 ? -1 : 1;
    team.pieces = RELAY_RULES.pieces;
    team.passedAt = this.clock.time;
    team.idleSince = this.clock.time;
    team.fallen = null;
  }

  private swap(team: Relay, to: Slot): void {
    team.runner = to;
    team.x = RELAY_RULES.half * team.dir;
    this.turnRound(team);
  }

  private hunt(dt: number, events: RelayEvent[]): void {
    const R = RELAY_RULES;
    const { hare } = this;
    const now = this.clock.time;
    const team = this.teams[hare.lane];
    const gap = team.x - hare.x;
    const rest = (seconds: number) => Object.assign(hare, { state: 'rest', until: now + seconds });
    if (hare.state === 'move') {
      if (now < hare.until) return;
      hare.arrived = now;
      rest(0.35);
      return;
    }
    if (hare.state === 'run') {
      if (now - hare.arrived > R.boredS) {
        this.lure(otherSide(hare.lane));
        return;
      }
      hare.facing = gap >= 0 ? 1 : -1;
      const way = Math.min(Math.abs(gap), R.hareSpeed * dt);
      hare.x += hare.facing * way;
      // Kurz vor der Übergabe lässt er ab.
      const close = R.half - Math.abs(team.x) < 0.7;
      if (Math.abs(gap) > R.snapAt || close || now < team.tripUntil) return;
      Object.assign(hare, { state: 'wind', until: now + R.windS });
      events.push({ type: 'wind' });
      return;
    }
    if (hare.state === 'wind') {
      hare.facing = gap >= 0 ? 1 : -1;
      hare.x += (gap - hare.facing * 0.9) * Math.min(1, dt * 7);
      if (now < hare.until) return;
      Object.assign(hare, { state: 'snap', until: now + R.snapS });
      const safe = hopHeight(team.hop, now, 1) > 0.3 || Math.abs(gap) > R.snapAt + 0.4;
      if (safe) events.push({ type: 'leap', team });
      else {
        team.pieces = Math.max(1, team.pieces - 1);
        this.tally.count(team.runner, 'gebissen');
        events.push({ type: 'bite', team });
      }
      return;
    }
    if (now < hare.until) return;
    if (hare.state === 'snap') rest(R.hareRestS);
    else hare.state = 'run';
  }
}
