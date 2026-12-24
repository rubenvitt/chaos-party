/**
 * Logik von Kreisel-Kampf (rein, MG-060): Drei Runden aus Aufziehen und Kampf. Kurbeln gibt dem
 * Kreisel Schwung. In der Schüssel kostet jeder Zusammenstoß Schwung, den schwächeren Kreisel mehr.
 * Wer über den Strich wickelt, dessen Schnur klemmt, und der Schwung ist dahin. Wer umfällt, ist für die Runde raus.
 */
import { MatchRules, StickCrank, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const KREISEL_RULES = {
  rounds: 3,
  windS: 4.2,
  fightS: 9.3,
  pauseS: 2,
  /** Umdrehungen für vollen Schwung (1). Zurückdrehen wickelt wieder ab. */
  fullTurns: 7.5,
  startSpin: 0.15,
  /** Über dem Strich klemmt die Schnur: So viel Schwung kostet jede ganze Aufwicklung zu viel. */
  jam: 1.6,
  minSpin: 0.3,
  /** Schwungverlust je Sekunde: fest und je Schwung. */
  tire: 0.03,
  tireSpin: 0.03,
  fallAt: 0.12,
  bowl: 4.3,
  body: 0.62,
  /** Lenken, Gefälle zur Mitte, Reibung. */
  steer: 11,
  slope: 1.5,
  drag: 0.9,
  bounce: 1,
  /** Schwungverlust je m/s Aufprall. */
  hurt: 0.022,
  minHit: 1.6,
  /** Punkte nach Platz in der Runde und für jeden Rempler, den man selbst fährt. */
  place: [12, 6, 3, 0],
  hitPoints: 1,
} as const;

export type Phase = 'aufziehen' | 'kampf' | 'pause';

export interface Top {
  readonly slot: Slot;
  crank: StickCrank;
  x: number;
  z: number;
  vx: number;
  vz: number;
  stickX: number;
  stickY: number;
  /** Aufgewickelt (1 = genau am Strich) und der Schwung, der daraus wird. */
  wound: number;
  spin: number;
  /** Umgefallen in dieser Runde, und als Wievielter von hinten. */
  out: boolean;
  /** Umgekippt (wer am Ende der Runde noch steht, ist `out`, aber nicht umgefallen). */
  fallen: boolean;
  hitAt: number;
}

export interface KreiselEvent {
  readonly type: 'wind' | 'fight' | 'hit' | 'fall' | 'round';
  readonly slot?: Slot;
  readonly at?: { readonly x: number; readonly z: number };
  readonly power?: number;
}

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'letzter', min: 2, text: (name, n) => `${name} dreht ${n}× als Letzter.` },
  { kind: 'top', stat: 'rempler', min: 5, text: (name, n) => `${name} rempelt ${n}×.` },
  { kind: 'top', stat: 'klemmt', min: 2, text: (name, n) => `${name} überdreht ${n}×.` },
];

export class KreiselLogic extends MatchRules<'letzter' | 'rempler' | 'klemmt'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly tops: Top[];
  phase: Phase = 'aufziehen';
  round = 1;
  phaseEndsAt: number = KREISEL_RULES.windS;
  private standing: number;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    const { startSpin } = KREISEL_RULES;
    this.standing = slots.length;
    this.tops = slots.map((slot) => {
      const still = {
        x: 0,
        z: 0,
        vx: 0,
        vz: 0,
        stickX: 0,
        stickY: 0,
        out: false,
        fallen: false,
        hitAt: -1,
      };
      return { slot, crank: new StickCrank(), wound: startSpin, spin: startSpin, ...still };
    });
    this.line();
  }

  top(slot: Slot): Top | undefined {
    return this.tops.find((top) => top.slot === slot);
  }

  move(slot: Slot, x: number, y: number): null {
    const top = this.top(slot);
    if (!top || this.finished) return null;
    if (this.phase === 'aufziehen') top.crank.move(x, y);
    top.stickX = x;
    top.stickY = y;
    return null;
  }

  step(dt: number): KreiselEvent[] {
    if (this.finished) return [];
    const events: KreiselEvent[] = [];
    this.clock.tick(dt);
    if (this.phase === 'aufziehen') this.wind(dt);
    if (this.phase === 'kampf') this.fight(events, dt);
    const alone = this.phase === 'kampf' && this.standing <= 1;
    if (this.clock.time >= this.phaseEndsAt || alone) this.advance(events);
    return events;
  }

  private wind(dt: number): void {
    const R = KREISEL_RULES;
    for (const top of this.tops) {
      top.crank.step(dt);
      const wound = R.startSpin + Math.abs(top.crank.turns) / R.fullTurns;
      top.wound = wound;
      top.spin = Math.max(
        R.minSpin * Math.min(1, wound),
        wound - Math.max(0, wound - 1) * (1 + R.jam),
      );
    }
  }

  private advance(events: KreiselEvent[]): void {
    const R = KREISEL_RULES;
    const now = this.clock.time;
    if (this.phase === 'aufziehen') {
      this.phase = 'kampf';
      this.phaseEndsAt = now + R.fightS;
      for (const { slot, wound } of this.tops) if (wound > 1.15) this.tally.count(slot, 'klemmt');
      events.push({ type: 'fight' });
    } else if (this.phase === 'kampf') {
      // Wer noch steht, bekommt seinen Platz nach Schwung.
      const left = this.tops.filter(({ out }) => !out).sort((a, b) => a.spin - b.spin);
      for (const top of left) this.rank(top);
      this.phase = 'pause';
      this.phaseEndsAt = this.round < R.rounds ? now + R.pauseS : Infinity;
      events.push({ type: 'round' });
    } else {
      this.round++;
      this.phase = 'aufziehen';
      this.phaseEndsAt = now + R.windS;
      this.standing = this.tops.length;
      for (const top of this.tops) {
        top.crank = new StickCrank();
        top.wound = top.spin = R.startSpin;
        top.out = top.fallen = false;
      }
      this.line();
      events.push({ type: 'wind' });
    }
  }

  /** Vergibt die Punkte des schlechtesten noch freien Platzes. */
  private rank(top: Top): void {
    top.out = true;
    this.standing--;
    const { place } = KREISEL_RULES;
    this.board.add(top.slot, place[this.standing] ?? 0);
    if (this.standing === 0) this.tally.count(top.slot, 'letzter');
  }

  private fight(events: KreiselEvent[], dt: number): void {
    const R = KREISEL_RULES;
    const active = this.tops.filter(({ out }) => !out);
    for (const top of active) {
      top.vx += (top.stickX * R.steer - top.x * R.slope - top.vx * R.drag) * dt;
      top.vz += (top.stickY * R.steer - top.z * R.slope - top.vz * R.drag) * dt;
      top.x += top.vx * dt;
      top.z += top.vz * dt;
      this.keepInside(top);
      top.spin -= (R.tire + R.tireSpin * top.spin) * dt;
    }
    for (const [index, a] of active.entries()) {
      for (const b of active.slice(index + 1)) this.collide(a, b, events);
    }
    // Der Schwächste fällt zuerst, damit gleichzeitige Stürze eindeutig sind.
    for (const top of active.sort((a, b) => a.spin - b.spin)) {
      if (top.spin > R.fallAt || this.standing <= 1) continue;
      this.rank(top);
      top.fallen = true;
      events.push({ type: 'fall', slot: top.slot, at: { x: top.x, z: top.z } });
    }
  }

  private keepInside(top: Top): void {
    const reach = KREISEL_RULES.bowl - KREISEL_RULES.body;
    const r = Math.hypot(top.x, top.z);
    if (r <= reach) return;
    const [nx, nz] = [top.x / r, top.z / r];
    const out = top.vx * nx + top.vz * nz;
    top.x = nx * reach;
    top.z = nz * reach;
    if (out <= 0) return;
    top.vx -= nx * out * 1.6;
    top.vz -= nz * out * 1.6;
  }

  private collide(a: Top, b: Top, events: KreiselEvent[]): void {
    const R = KREISEL_RULES;
    const gap = Math.hypot(b.x - a.x, b.z - a.z);
    if (gap >= R.body * 2) return;
    const [nx, nz] = gap < 1e-6 ? [1, 0] : [(b.x - a.x) / gap, (b.z - a.z) / gap];
    const push = (R.body * 2 - gap) / 2;
    a.x -= nx * push;
    a.z -= nz * push;
    b.x += nx * push;
    b.z += nz * push;
    // Wie schnell jeder auf den anderen zufährt.
    const [fromA, fromB] = [a.vx * nx + a.vz * nz, -(b.vx * nx + b.vz * nz)];
    const impact = fromA + fromB;
    if (impact <= 0) return;
    // Schwung ist Wucht: Der stärkere Kreisel schleudert den anderen weiter weg.
    const [powerA, powerB] = [a.spin, b.spin];
    const total = powerA + powerB;
    const [shareA, shareB] = [(powerB / total) * R.bounce, (powerA / total) * R.bounce];
    a.vx -= nx * impact * 2 * shareA;
    a.vz -= nz * impact * 2 * shareA;
    b.vx += nx * impact * 2 * shareB;
    b.vz += nz * impact * 2 * shareB;
    if (impact < R.minHit) return;
    // Wer selbst Anlauf nimmt, steckt weniger ein.
    const brave = Math.max(-0.6, Math.min(0.6, (fromA - fromB) / impact / 2));
    a.spin -= impact * R.hurt * 2 * (powerB / total) * (1 - brave);
    b.spin -= impact * R.hurt * 2 * (powerA / total) * (1 + brave);
    const attacker = fromA > fromB ? a : b;
    a.hitAt = b.hitAt = this.clock.time;
    this.board.add(attacker.slot, R.hitPoints);
    this.tally.count(attacker.slot, 'rempler');
    const at = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    events.push({ type: 'hit', slot: attacker.slot, at, power: impact });
  }

  /** Startplätze am Schüsselrand, jede Runde eins weiter. */
  private line(): void {
    const count = this.tops.length;
    for (const [index, top] of this.tops.entries()) {
      const angle = ((index + this.round) / count) * Math.PI * 2 + Math.PI / 4;
      top.x = Math.cos(angle) * 2.9;
      top.z = Math.sin(angle) * 2.9;
      top.vx = top.vz = 0;
    }
  }
}
