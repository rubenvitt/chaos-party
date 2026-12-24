/**
 * Logik von Marshmallow-Feuer (rein, MG-054): Ein Marshmallow mit vier Seiten dreht sich über der
 * Glut. Pusten heizt die Glut träge an, sie bräunt nur die Seite, die gerade unten ist. Sind alle
 * Seiten mindestens goldbraun, geht er an die Kundschaft und der nächste kommt.
 */
import { MatchRules, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const GLUT_RULES = {
  sides: 4,
  /** Bräune: ab `gold` goldbraun, ab `burnt` schwarz. Neue Marshmallows sind ungleich vorgebräunt. */
  gold: 60,
  burnt: 105,
  startMax: 48,
  /** Bräune je Sekunde bei voller Glut genau über der Mitte. */
  toastPerS: 95,
  /** Wie schnell die Glut anspringt und wieder nachlässt (s). */
  warmS: 0.16,
  coolS: 0.24,
  /** So lange am Stück gepustet, dann schlägt eine Stichflamme hoch. */
  flareAfterS: 0.95,
  flareHeat: 2.4,
  /** Umdrehungen je Sekunde (von bis); jeder Marshmallow dreht anders. */
  spin: [0.2, 0.32],
  points: { gold: 2, perfect: 5, allGold: 4, burnt: -1 },
  /** Genau golden: so nah an der Mitte des goldenen Bereichs. */
  ideal: 82,
  idealSpan: 20,
  nextS: 0.7,
} as const;

export interface Marshmallow {
  readonly id: number;
  /** Bräune je Seite (0 = roh). */
  readonly sides: number[];
  /** Stellung in Umdrehungen; bei 0 liegt Seite 0 genau über der Glut. */
  turn: number;
  readonly spin: number;
}

export interface Griller {
  readonly slot: Slot;
  marshmallow: Marshmallow;
  /** Ab wann der Marshmallow über der Glut hängt (nach dem Wechsel kurz später). */
  readyAt: number;
  blowSince: number | null;
  /** Glut 0–1, bei Stichflamme bis `flareHeat`. */
  heat: number;
  flaring: boolean;
}

export interface GlutEvent {
  readonly type: 'gold' | 'burnt' | 'flare' | 'serve';
  readonly slot: Slot;
  readonly points?: number;
}

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'perfekt',
    min: 2,
    text: (name, n) => `${name} röstet ${n}× rundum golden.`,
  },
  { kind: 'top', stat: 'kohle', min: 3, text: (name, n) => `${name} macht ${n} Seiten zu Kohle.` },
  { kind: 'top', stat: 'flamme', min: 3, text: (name, n) => `${name} zündet ${n} Stichflammen.` },
];

export class GlutLogic extends MatchRules<'perfekt' | 'kohle' | 'flamme'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly grillers: Griller[];
  /** Vorrat: jede Person bekommt dieselbe Folge. */
  private readonly bag: Omit<Marshmallow, 'id' | 'turn'>[] = [];

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.grillers = slots.map((slot) => {
      const start = { readyAt: 0.3, blowSince: null, heat: 0, flaring: false };
      return { slot, marshmallow: this.fresh(0), ...start };
    });
  }

  griller(slot: Slot): Griller | undefined {
    return this.grillers.find((griller) => griller.slot === slot);
  }

  /** Seite über der Glut und wie mittig sie liegt (1 = genau, 0 = Kante). */
  facing({ turn }: Marshmallow): { side: number; centered: number } {
    const { sides } = GLUT_RULES;
    const at = (((turn * sides) % sides) + sides) % sides;
    const side = Math.round(at) % sides;
    return { side, centered: 1 - Math.abs(at - Math.round(at)) * 2 };
  }

  blow(slot: Slot, on: boolean): null {
    const me = this.griller(slot);
    if (!me || this.finished) return null;
    if (!on) me.blowSince = null;
    else me.blowSince ??= this.clock.time;
    return null;
  }

  step(dt: number): GlutEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    return this.grillers.flatMap((me) => this.roast(me, dt));
  }

  private roast(me: Griller, dt: number): GlutEvent[] {
    const R = GLUT_RULES;
    const now = this.clock.time;
    const { slot, marshmallow } = me;
    const events: GlutEvent[] = [];
    const flaring = me.blowSince !== null && now - me.blowSince > R.flareAfterS;
    if (flaring && !me.flaring) {
      this.tally.count(slot, 'flamme');
      events.push({ type: 'flare', slot });
    }
    me.flaring = flaring;
    const goal = flaring ? R.flareHeat : me.blowSince === null ? 0 : 1;
    me.heat += (goal - me.heat) * Math.min(1, dt / (goal > me.heat ? R.warmS : R.coolS));
    if (now < me.readyAt) return events;
    marshmallow.turn += marshmallow.spin * dt;
    const { side, centered } = this.facing(marshmallow);
    const before = marshmallow.sides[side] ?? 0;
    const after = before + me.heat * R.toastPerS * (0.35 + 0.65 * centered) * dt;
    marshmallow.sides[side] = after;
    if (before < R.gold && after >= R.gold) events.push({ type: 'gold', slot });
    if (before < R.burnt && after >= R.burnt) {
      this.tally.count(slot, 'kohle');
      events.push({ type: 'burnt', slot });
    }
    if (marshmallow.sides.every((brown) => brown >= R.gold)) events.push(this.serve(me));
    return events;
  }

  private serve(me: Griller): GlutEvent {
    const { points: P, burnt, nextS } = GLUT_RULES;
    const black = me.marshmallow.sides.filter((brown) => brown >= burnt).length;
    const { ideal, idealSpan } = GLUT_RULES;
    const worth = me.marshmallow.sides.map((brown) => {
      if (brown >= burnt) return P.burnt;
      const off = Math.min(1, Math.abs(brown - ideal) / idealSpan);
      return Math.round(P.perfect + (P.gold - P.perfect) * off);
    });
    const points = worth.reduce((sum, side) => sum + side, 0) + (black === 0 ? P.allGold : 0);
    if (black === 0) this.tally.count(me.slot, 'perfekt');
    this.board.add(me.slot, points);
    me.marshmallow = this.fresh(me.marshmallow.id + 1);
    me.readyAt = this.clock.time + nextS;
    return { type: 'serve', slot: me.slot, points };
  }

  private fresh(id: number): Marshmallow {
    const { sides, startMax, spin } = GLUT_RULES;
    while (this.bag.length <= id) {
      const way = this.rng.next() < 0.5 ? -1 : 1;
      this.bag.push({
        sides: Array.from({ length: sides }, () => this.rng.next() * startMax),
        spin: way * (spin[0] + this.rng.next() * (spin[1] - spin[0])),
      });
    }
    const next = this.bag[id] ?? { sides: [0, 0, 0, 0], spin: spin[0] };
    return { id, turn: 0.125, spin: next.spin, sides: [...next.sides] };
  }
}
