/**
 * Logik von Sockenpaare (rein, MG-154): Waschkeller voller Socken, jedes Muster genau zweimal. Ein
 * Muster ist eine Farbe **und** eine Zeichnung, darum gibt es zu jeder Socke täuschend ähnliche.
 * Wumms rumpelt in Abständen und wirft alles, was am Boden liegt, an neue Plätze.
 */
import {
  MatchRules,
  clampToBounds,
  createWalker,
  distance,
  isStunned,
  polar,
  randomInBounds,
  resolveBumps,
  setWalkerStick,
  stationAt,
  stepWalker,
  stunWalker,
  type HighlightRule,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const PAAR_RULES = {
  halfX: 7.2,
  halfZ: 4.8,
  walk: { speed: 4.6, dashFactor: 1, dashS: 0, dashCooldownS: 1 },
  body: { bodyRadius: 0.45, knockback: 0, stunS: 0 },
  reach: 1.05,
  snatch: 1.35,
  /** Farben mal Zeichnungen = Muster; so viele Paare liegen gleichzeitig herum. */
  colors: 3,
  prints: 3,
  pairs: 8,
  /** Nach einem falschen Griff steht man so lange da (s). */
  muddleS: 0.8,
  /** Abstand der Schleudergänge (s), Vorwarnung und Flugzeit der Socken. */
  spinS: [8, 10.5],
  warnS: 1.4,
  flyS: 0.6,
  /** Jedes vierte Paar glitzert und zählt so viel. */
  glitter: 0.25,
  glitterWorth: 3,
  goal: 17,
} as const;

const R = PAAR_RULES;
export const CELLAR = { kind: 'rect', halfX: R.halfX, halfZ: R.halfZ } as const;
const FLOOR = { kind: 'rect', halfX: R.halfX - 0.6, halfZ: R.halfZ - 0.6 } as const;
/** Wumms steht hinten in der Mitte. */
export const WUMMS = { x: 0, z: R.halfZ + 0.9 } as const;
export const PATTERNS = R.colors * R.prints;

export interface Sock {
  readonly id: number;
  readonly pattern: number;
  readonly glitter: boolean;
  x: number;
  z: number;
  /** Woher und seit wann sie fliegt (Schleudern, Wegwerfen). */
  fromX: number;
  fromZ: number;
  flewAt: number;
}

export interface Matcher extends WalkerState {
  readonly slot: Slot;
  held: Sock | null;
}

export interface PaarEvent {
  readonly type: 'take' | 'pair' | 'snatch' | 'wrong' | 'drop' | 'warn' | 'spin' | 'won';
  readonly slot?: Slot;
  readonly x: number;
  readonly z: number;
  readonly pattern?: number;
}

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'schnapp', min: 1, text: (n, c) => `${n} schnappt ${c}× fremde Socken.` },
  { kind: 'top', stat: 'daneben', min: 2, text: (n, c) => `${n} sieht ${c}× doppelt.` },
];

export class PaarLogic extends MatchRules<'schnapp' | 'daneben'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly people: Matcher[];
  readonly socks: Sock[] = [];
  winner: Slot | null = null;
  spinAt = 0;
  spins = 0;
  private serial = 0;
  private warned = false;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.people = slots.map((slot, index) => {
      const x = (index - (slots.length - 1) / 2) * 2.4;
      return { ...createWalker(x, -R.halfZ + 0.6), slot, held: null };
    });
    while (this.socks.length < R.pairs * 2) this.addPair();
    this.planSpin();
  }

  override get finished(): boolean {
    return this.winner !== null || super.finished;
  }

  person(slot: Slot): Matcher | undefined {
    return this.people.find((person) => person.slot === slot);
  }

  steer(slot: Slot, x: number, y: number): null {
    const person = this.person(slot);
    if (person) setWalkerStick(person, x, y);
    return null;
  }

  /** Liegt die Socke schon, oder fliegt sie noch? */
  landed(sock: Sock): boolean {
    return this.clock.time >= sock.flewAt + R.flyS;
  }

  /** A: aufheben, das Paar schließen oder dem anderen den Zwilling wegschnappen. */
  grab(slot: Slot): PaarEvent | null {
    const me = this.person(slot);
    const now = this.clock.time;
    if (!me || this.finished || isStunned(me, now)) return null;
    const { held } = me;
    if (held) {
      const rivals = this.people.filter((o) => o !== me && o.held?.pattern === held.pattern);
      const victim = stationAt(rivals, me, R.snatch);
      if (victim) {
        victim.held = null;
        this.tally.count(slot, 'schnapp');
        return this.pair(me, held, 'snatch');
      }
    }
    const sock = stationAt(
      this.socks.filter((item) => this.landed(item)),
      me,
      R.reach,
    );
    if (!sock) return null;
    this.socks.splice(this.socks.indexOf(sock), 1);
    const at = { slot, x: sock.x, z: sock.z, pattern: sock.pattern };
    if (!held) {
      me.held = sock;
      return { type: 'take', ...at };
    }
    if (held.pattern === sock.pattern) return this.pair(me, sock, 'pair');
    me.held = null;
    for (const item of [held, sock]) this.fling(item, me);
    stunWalker(me, now, R.muddleS);
    this.tally.count(slot, 'daneben');
    return { type: 'wrong', ...at };
  }

  /** B: die eigene Socke wieder hinlegen. */
  drop(slot: Slot): PaarEvent | null {
    const me = this.person(slot);
    if (!me?.held || this.finished) return null;
    const { held, x, z } = me;
    me.held = null;
    Object.assign(held, { x, z, fromX: x, fromZ: z, flewAt: this.clock.time - R.flyS });
    this.socks.push(held);
    return { type: 'drop', slot, x, z };
  }

  step(dt: number): PaarEvent[] {
    if (this.finished) return [];
    const events: PaarEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    for (const person of this.people) stepWalker(person, dt, now, R.walk, CELLAR);
    resolveBumps(this.people, now, R.body, CELLAR);
    if (!this.warned && now >= this.spinAt - R.warnS) {
      this.warned = true;
      events.push({ type: 'warn', ...WUMMS });
    }
    if (now >= this.spinAt) {
      for (const sock of this.socks) this.fling(sock, sock);
      this.spins++;
      this.planSpin();
      events.push({ type: 'spin', ...WUMMS });
    }
    return events;
  }

  private pair(me: Matcher, { glitter, pattern }: Sock, type: 'pair' | 'snatch'): PaarEvent {
    const { slot, x, z } = me;
    me.held = null;
    this.addPair();
    if (this.board.add(slot, glitter ? R.glitterWorth : 1) >= R.goal) this.winner = slot;
    return { type: this.winner === slot ? 'won' : type, slot, x, z, pattern };
  }

  /** Neues Paar aus der Trommel, ein Muster, das gerade nicht im Spiel ist (wenn möglich). */
  private addPair(): void {
    const inPlay = new Set([
      ...this.socks.map(({ pattern }) => pattern),
      ...this.people.flatMap(({ held }) => (held ? [held.pattern] : [])),
    ]);
    const free = Array.from({ length: PATTERNS }, (_, n) => n).filter((n) => !inPlay.has(n));
    const pattern = free[Math.floor(this.rng.next() * free.length)] ?? 0;
    const glitter = this.rng.next() < R.glitter;
    for (let n = 0; n < 2; n++) {
      const sock = { id: this.serial++, pattern, glitter, ...WUMMS, fromX: 0, fromZ: 0, flewAt: 0 };
      this.fling(sock, WUMMS);
      // Beim Start liegt schon alles.
      if (this.clock.time === 0) sock.flewAt = -R.flyS;
    }
  }

  private fling(sock: Sock, from: { readonly x: number; readonly z: number }): void {
    const at = this.freeSpot(sock);
    Object.assign(sock, { fromX: from.x, fromZ: from.z, ...at, flewAt: this.clock.time });
    if (!this.socks.includes(sock)) this.socks.push(sock);
  }

  private freeSpot(sock: Sock): { x: number; z: number } {
    let at = { x: 0, z: 0 };
    for (let attempt = 0; attempt < 30; attempt++) {
      at = randomInBounds(() => this.rng.next(), FLOOR);
      const free = this.socks.every((o) => o === sock || distance(o, at) > 1.25);
      if (free && this.people.every((person) => distance(person, at) > 0.9)) return at;
    }
    const nudge = polar(this.rng.next() * Math.PI * 2, 0.5);
    return clampToBounds(at.x + nudge.x, at.z + nudge.z, FLOOR);
  }

  private planSpin(): void {
    const [from, to] = R.spinS;
    this.spinAt = this.clock.time + from + this.rng.next() * (to - from);
    this.warned = false;
  }
}
