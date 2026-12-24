/**
 * Logik von Seifenblasen-Platzer (rein, MG-007): Vor der Badezimmerwand steigen Blasen auf, jede
 * in der Farbe eines Platzes (mit seinem Symbol), dazu ab und zu eine goldene für alle. Man
 * bewegt einen Zielring über die Wand (x/y) und piekst mit A. Kleine Blasen sind schneller und
 * zählen mehr. Wer eine fremde erwischt, steckt kurz selbst in einer Blase; die fremde Blase ist
 * dann auch weg, was dem anderen Punkte nimmt.
 */
import { MatchRules, Spawner, uniqueMax, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const BLASEN_RULES = {
  halfX: 7,
  bottomY: 0.4,
  topY: 7.4,
  aimSpeed: 9,
  /** Klein, mittel, groß: Radius, Steigtempo, Punkte. */
  sizes: [
    { radius: 0.4, rise: 2.1, points: 3 },
    { radius: 0.6, rise: 1.6, points: 2 },
    { radius: 0.85, rise: 1.25, points: 1 },
  ],
  gold: { radius: 0.5, rise: 2.6, points: 5 },
  goldEveryS: 6,
  /** Seitliches Schaukeln. */
  sway: 0.5,
  /** Zielhilfe: So viel größer als die Blase darf der Abstand sein. */
  assist: 0.12,
  pokeCooldownS: 0.3,
  missS: 0.55,
  trappedS: 1.8,
  finaleS: 7,
} as const;

const SPAWNS = { firstS: 0.2, everyS: 0.46, finaleEveryS: 0.3, warnS: 0 } as const;

export interface Aimer {
  readonly slot: Slot;
  x: number;
  y: number;
  stickX: number;
  stickY: number;
  readyAt: number;
  trappedUntil: number;
}

export interface Bubble {
  readonly id: number;
  /** Farbe dieses Platzes, `null` = golden, für alle. */
  readonly owner: Slot | null;
  readonly size: number;
  readonly radius: number;
  readonly rise: number;
  readonly points: number;
  readonly baseX: number;
  readonly phase: number;
  readonly bornAt: number;
  x: number;
  y: number;
}

export type BlasenEvent =
  | { readonly type: 'spawn' | 'gone'; readonly bubble: Bubble }
  | { readonly type: 'pop'; readonly bubble: Bubble; readonly who: Aimer }
  | { readonly type: 'trapped'; readonly bubble: Bubble; readonly who: Aimer }
  | { readonly type: 'miss'; readonly who: Aimer }
  | { readonly type: 'finale' };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'gold', min: 2, text: (name, n) => `${name} piekst ${n} goldene Blasen.` },
  {
    kind: 'top',
    stat: 'gefangen',
    min: 2,
    text: (name, n) => `${name} steckt ${n}× in einer Blase.`,
  },
  { kind: 'top', stat: 'klein', min: 3, text: (name, n) => `${name} trifft ${n} Winzlinge.` },
];

export class BlasenLogic extends MatchRules<'gold' | 'gefangen' | 'klein'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly aimers: Aimer[];
  readonly bubbles: Bubble[] = [];
  private readonly spawner = new Spawner(SPAWNS);
  private readonly deck: Slot[] = [];
  private nextGoldAt: number = BLASEN_RULES.goldEveryS;
  private nextId = 1;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, BLASEN_RULES.finaleS);
    this.aimers = slots.map((slot, index) => {
      const x = ((index + 0.5) / slots.length - 0.5) * 10;
      return { slot, x, y: 3.5, stickX: 0, stickY: 0, readyAt: 0, trappedUntil: 0 };
    });
  }

  aimer(slot: Slot): Aimer | undefined {
    return this.aimers.find((aimer) => aimer.slot === slot);
  }

  setStick(slot: Slot, x: number, y: number): void {
    const aimer = this.aimer(slot);
    if (!aimer) return;
    const scale = 1 / Math.max(1, Math.hypot(x, y));
    aimer.stickX = x * scale;
    aimer.stickY = y * scale;
  }

  isTrapped(aimer: Aimer): boolean {
    return this.clock.time < aimer.trappedUntil;
  }

  /** Die Blase unter einem Zielpunkt; überlappen mehrere, zählt die mit der nächsten Mitte. */
  bubbleAt(x: number, y: number): Bubble | null {
    const hit = this.bubbles.filter(
      (b) => Math.hypot(b.x - x, b.y - y) <= b.radius + BLASEN_RULES.assist,
    );
    return uniqueMax(hit, (b) => -Math.hypot(b.x - x, b.y - y)) ?? hit[0] ?? null;
  }

  /** A: pieksen. */
  poke(slot: Slot): BlasenEvent | null {
    const who = this.aimer(slot);
    const now = this.clock.time;
    if (!who || this.finished || now < who.readyAt || this.isTrapped(who)) return null;
    const bubble = this.bubbleAt(who.x, who.y);
    who.readyAt = now + (bubble ? BLASEN_RULES.pokeCooldownS : BLASEN_RULES.missS);
    if (!bubble) return { type: 'miss', who };
    this.bubbles.splice(this.bubbles.indexOf(bubble), 1);
    if (bubble.owner !== null && bubble.owner !== slot) {
      who.trappedUntil = now + BLASEN_RULES.trappedS;
      this.tally.count(slot, 'gefangen');
      return { type: 'trapped', bubble, who };
    }
    this.board.add(slot, bubble.points);
    if (bubble.owner === null) this.tally.count(slot, 'gold');
    else if (bubble.size === 0) this.tally.count(slot, 'klein');
    return { type: 'pop', bubble, who };
  }

  step(dt: number): BlasenEvent[] {
    if (this.finished) return [];
    const { clock } = this;
    const { halfX, bottomY, topY, aimSpeed, sway } = BLASEN_RULES;
    const events: BlasenEvent[] = [];
    if (clock.tick(dt).finaleStarted) events.push({ type: 'finale' });
    const now = clock.time;
    for (let n = this.spawner.poll(now, clock.finale, clock.limitS); n > 0; n--) {
      events.push({ type: 'spawn', bubble: this.blow(this.draw(), now) });
    }
    if (now >= this.nextGoldAt) {
      this.nextGoldAt += BLASEN_RULES.goldEveryS;
      events.push({ type: 'spawn', bubble: this.blow(null, now) });
    }
    for (const who of this.aimers) {
      if (this.isTrapped(who)) continue;
      who.x = Math.max(-halfX, Math.min(halfX, who.x + who.stickX * aimSpeed * dt));
      who.y = Math.max(bottomY, Math.min(topY, who.y + who.stickY * aimSpeed * dt));
    }
    for (const bubble of [...this.bubbles]) {
      bubble.y += bubble.rise * dt;
      bubble.x = bubble.baseX + Math.sin((now - bubble.bornAt) * 1.8 + bubble.phase) * sway;
      if (bubble.y < topY + bubble.radius) continue;
      this.bubbles.splice(this.bubbles.indexOf(bubble), 1);
      events.push({ type: 'gone', bubble });
    }
    return events;
  }

  /** Nächste Farbe: gemischter Stapel, damit jeder gleich viele Blasen bekommt. */
  private draw(): Slot {
    if (this.deck.length === 0) this.deck.push(...this.slots);
    const slot = this.rng.pick(this.deck);
    this.deck.splice(this.deck.indexOf(slot), 1);
    return slot;
  }

  private blow(owner: Slot | null, now: number): Bubble {
    const { sizes, gold, halfX, sway } = BLASEN_RULES;
    const size = owner === null ? 0 : Math.floor(this.rng.next() * sizes.length);
    const kind = owner === null ? gold : (sizes[size] ?? sizes[1]);
    const baseX = (this.rng.next() * 2 - 1) * (halfX - sway - 0.6);
    const phase = this.rng.next() * Math.PI * 2;
    const bubble: Bubble = {
      id: this.nextId++,
      owner,
      size,
      ...kind,
      baseX,
      phase,
      bornAt: now,
      x: baseX,
      y: -kind.radius,
    };
    this.bubbles.push(bubble);
    return bubble;
  }
}
