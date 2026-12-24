/**
 * Logik von Teppich-Zieher (rein, MG-029): Es gibt einen Teppich weniger als Personen. Wer allein am
 * nächsten an der Mitte eines Teppichs steht, sammelt Punkte. Ziehen (A halten) dauert einen
 * Moment, der Teppich wackelt sichtbar; dann rutscht er zum Ziehenden, und wer noch darauf steht,
 * fällt um. Ziehende sammeln nichts und fallen um, wenn jemand in sie hineinrennt.
 */
import {
  MatchRules,
  bouncePucks,
  clampToRect,
  createShover,
  distance,
  isMoving,
  isSafe,
  isStunned,
  nearestWithin,
  setWalkerStick,
  shove,
  stepShover,
  stunWalker,
  type HighlightRule,
  type Point,
  type Shover,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const TEPPICH_RULES = {
  halfX: 6.4,
  halfZ: 3.9,
  speed: 4,
  friction: 4,
  rugRadius: 1.05,
  /** Teppiche rutschen in dieser Zeit zum Ziehenden und liegen dann so weit vor ihm. */
  slideS: 0.25,
  layAt: 0.8,
  pull: { reach: 3.6, seconds: 0.85, restS: 0.5 },
  bodyRadius: 0.45,
  stunS: 1.25,
  graceS: 1.3,
  payS: 0.6,
  tumblePoints: 2,
  finaleS: 8,
  finalePullS: 0.6,
} as const;

export interface Rug extends Point {
  readonly id: number;
  x: number;
  z: number;
  /** Rutscht gerade von `from` hierher (Ende der Bewegung in s). */
  from: Point;
  slideUntil: number;
}

export interface Tugger extends Shover {
  /** Zieht seit `pullAt` an Teppich `pulling`. */
  pulling: number | null;
  pullAt: number;
  pullReadyAt: number;
}

export type TeppichEvent =
  | { readonly type: 'finale' }
  | { readonly type: 'grab' | 'pay'; readonly who: Tugger }
  | { readonly type: 'yank'; readonly who: Tugger; readonly fallen: readonly Tugger[] }
  | { readonly type: 'bowl'; readonly who: Tugger; readonly by: Tugger };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'zug', min: 2, text: (name, n) => `${name} zieht ${n}× den Teppich weg.` },
  { kind: 'top', stat: 'rempler', min: 2, text: (name, n) => `${name} erwischt ${n} beim Ziehen.` },
  { kind: 'top', stat: 'sturz', min: 3, text: (name, n) => `${name} landet ${n}× auf dem Po.` },
];

export class TeppichLogic extends MatchRules<'zug' | 'rempler' | 'sturz'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly tuggers: Tugger[];
  readonly rugs: Rug[];
  private payAt: number = TEPPICH_RULES.payS;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, TEPPICH_RULES.finaleS);
    const count = slots.length - 1;
    const turn = rng.next() * Math.PI * 2;
    this.rugs = Array.from({ length: count }, (_, id) => {
      const angle = turn + (id / count) * Math.PI * 2;
      const x = Math.cos(angle) * 3;
      const z = Math.sin(angle) * 1.9;
      return { id, x, z, from: { x, z }, slideUntil: 0 };
    });
    this.tuggers = slots.map((slot, index) => {
      const x = ((index + 0.5) / slots.length - 0.5) * 10;
      const at = { x, z: index % 2 ? 3 : -3 };
      const body = createShover(slot, at.x, at.z, Math.atan2(-at.x, -at.z));
      return { ...body, pulling: null, pullAt: 0, pullReadyAt: 1 };
    });
  }

  tugger(slot: Slot): Tugger | undefined {
    return this.tuggers.find((who) => who.slot === slot);
  }

  /** Wem ein Teppich gerade gehört: am nächsten an der Mitte, auf den Beinen, nicht am Ziehen. */
  ownerOf(rug: Rug): Tugger | null {
    const now = this.clock.time;
    if (now < rug.slideUntil) return null;
    return nearestWithin(this.tuggers, rug, TEPPICH_RULES.rugRadius, (who) => !isStunned(who, now));
  }

  /** Teppich unter der Figur. */
  rugUnder(who: Tugger): Rug | null {
    return nearestWithin(this.rugs, who, TEPPICH_RULES.rugRadius);
  }

  get pullSeconds(): number {
    return this.clock.finale ? TEPPICH_RULES.finalePullS : TEPPICH_RULES.pull.seconds;
  }

  /** Welchen Teppich `who` jetzt greifen würde: der nächste in Blickrichtung, nie der eigene. */
  rugInReach(who: Tugger): Rug | null {
    const under = this.rugUnder(who);
    const dir = { x: Math.sin(who.heading), z: Math.cos(who.heading) };
    const worth = (rug: Rug) => {
      const gap = distance(rug, who);
      return gap - 1.4 * (((rug.x - who.x) * dir.x + (rug.z - who.z) * dir.z) / Math.max(gap, 0.1));
    };
    return (
      this.rugs
        .filter((rug) => rug !== under && distance(rug, who) <= TEPPICH_RULES.pull.reach)
        .filter((rug) => this.clock.time >= rug.slideUntil)
        .sort((a, b) => worth(a) - worth(b))[0] ?? null
    );
  }

  setStick(slot: Slot, x: number, y: number): void {
    const who = this.tugger(slot);
    if (who) setWalkerStick(who, x, y);
  }

  grab(slot: Slot): TeppichEvent | null {
    const who = this.tugger(slot);
    const now = this.clock.time;
    if (who?.pulling !== null || isStunned(who, now) || now < who.pullReadyAt) return null;
    const rug = this.rugInReach(who);
    if (!rug) return null;
    Object.assign(who, { pulling: rug.id, pullAt: now });
    who.heading = Math.atan2(rug.x - who.x, rug.z - who.z);
    return { type: 'grab', who };
  }

  release(slot: Slot): void {
    const who = this.tugger(slot);
    if (!who || who.pulling === null) return;
    who.pulling = null;
    who.pullReadyAt = this.clock.time + TEPPICH_RULES.pull.restS;
  }

  step(dt: number): TeppichEvent[] {
    if (this.finished) return [];
    const events: TeppichEvent[] = [];
    if (this.clock.tick(dt).finaleStarted) events.push({ type: 'finale' });
    const now = this.clock.time;
    const { halfX, halfZ } = TEPPICH_RULES;
    for (const who of this.tuggers) {
      if (who.pulling === null) stepShover(who, dt, now, TEPPICH_RULES);
    }
    for (const who of this.tuggers) this.charge(who, now, events);
    bouncePucks(this.tuggers, TEPPICH_RULES.bodyRadius * 2, 0);
    for (const who of this.tuggers) Object.assign(who, clampToRect(who.x, who.z, halfX, halfZ));
    for (const who of this.tuggers) {
      if (who.pulling !== null && now >= who.pullAt + this.pullSeconds) this.yank(who, now, events);
    }
    if (now < this.payAt) return events;
    this.payAt += TEPPICH_RULES.payS;
    for (const rug of this.rugs) {
      const who = this.ownerOf(rug);
      if (who?.pulling !== null) continue;
      this.board.add(who.slot, 1);
      events.push({ type: 'pay', who });
    }
    return events;
  }

  /** In jemanden hineinrennen, der gerade zieht: Der kippt um. */
  private charge(by: Tugger, now: number, events: TeppichEvent[]): void {
    if (by.pulling !== null || isStunned(by, now) || !isMoving(by)) return;
    const reach = TEPPICH_RULES.bodyRadius * 2 + 0.12;
    const busy = (who: Tugger) => who !== by && who.pulling !== null && !isSafe(who, now);
    const who = nearestWithin(this.tuggers, by, reach, busy);
    if (!who) return;
    const [dx, dz] = [who.x - by.x, who.z - by.z];
    if (dx * by.stickX + dz * by.stickY <= 0) return;
    shove(who, dx, dz, 5, by.slot, now);
    this.tumble(who, now);
    this.board.add(by.slot, TEPPICH_RULES.tumblePoints);
    this.tally.count(by.slot, 'rempler');
    events.push({ type: 'bowl', who, by });
  }

  private yank(who: Tugger, now: number, events: TeppichEvent[]): void {
    const rug = this.rugs.find((one) => one.id === who.pulling);
    this.release(who.slot);
    if (!rug || now < rug.slideUntil) return;
    const { rugRadius, layAt, slideS, tumblePoints, halfX, halfZ } = TEPPICH_RULES;
    const gap = Math.max(0.1, distance(rug, who));
    const to = { x: (rug.x - who.x) / gap, z: (rug.z - who.z) / gap };
    const fallen = this.tuggers.filter((other) => {
      const on = other !== who && distance(other, rug) <= rugRadius;
      return on && !isSafe(other, now) && !isStunned(other, now);
    });
    for (const other of fallen) {
      shove(other, -to.x, -to.z, 3, who.slot, now);
      this.tumble(other, now);
      this.board.add(who.slot, tumblePoints);
      this.tally.count(who.slot, 'zug');
    }
    rug.from = { x: rug.x, z: rug.z };
    rug.slideUntil = now + slideS;
    const lay = Math.min(gap, layAt);
    Object.assign(
      rug,
      clampToRect(who.x + to.x * lay, who.z + to.z * lay, halfX - 0.6, halfZ - 0.6),
    );
    events.push({ type: 'yank', who, fallen });
  }

  private tumble(who: Tugger, now: number): void {
    who.pulling = null;
    stunWalker(who, now, TEPPICH_RULES.stunS);
    who.safeUntil = now + TEPPICH_RULES.stunS + TEPPICH_RULES.graceS;
    this.tally.count(who.slot, 'sturz');
  }
}
