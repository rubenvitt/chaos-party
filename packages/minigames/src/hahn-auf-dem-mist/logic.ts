/**
 * Logik vom Hahn auf dem Mist (rein, MG-224): Kletternde steigen von selbst den Misthaufen hinauf.
 * Der Hahn holt mit den Flügeln Schwung und pustet beim Loslassen alle herunter, die sich nicht
 * festkrallen. Krallen, Schwungholen und Pusten kosten Kraft, ein kurzer Tipp ist nur eine Finte.
 */
import { SoloRules, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const ROOSTER_RULES = {
  /** Aufstieg je s (1 = ganz oben). */
  climb: [0.2, 0.17, 0.155],
  /** Festkrallen: Kraft je s, Erholung je s; darunter geht es nicht los. */
  clingCost: 0.62,
  clingRest: 0.36,
  clingMin: 0.12,
  /** Schwung holen: volle Kraft nach … s. */
  windS: 0.75,
  /** Kürzer gedrückt ist eine Finte. */
  feintS: 0.3,
  /** Kraft des Hahns: je s Schwungholen, je Stoß, Erholung je s. */
  holdCost: 0.3,
  gustCost: 0.3,
  rest: [0.2, 0.24, 0.3],
  /** Wie weit es herunterweht (schwach bis stark). */
  blow: [0.12, 0.42],
  /** Rutscht so lange, danach Schonzeit. */
  slideS: 0.8,
  safeS: 0.5,
  top: [4, 4, 4],
  topS: 1,
  blown: [3, 2, 1],
} as const;

export interface Climber {
  readonly slot: Slot;
  /** 0 unten, 1 oben. */
  height: number;
  power: number;
  wants: boolean;
  clinging: boolean;
  slideUntil: number;
  slideFrom: number;
  slideTo: number;
  safeUntil: number;
  /** Steht oben und kräht bis … */
  topUntil: number;
}

export type RoosterEvent =
  | { readonly type: 'wind' | 'feint' }
  | { readonly type: 'gust'; readonly strength: number; readonly count: number }
  | { readonly type: 'blown' | 'top'; readonly who: Climber; readonly points: number }
  | { readonly type: 'held' | 'tired'; readonly who: Climber };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'gepustet',
    min: 4,
    text: (name, n) => `${name} pustet ${n}× jemanden runter.`,
  },
  { kind: 'top', stat: 'oben', min: 2, text: (name, n) => `${name} steht ${n}× ganz oben.` },
  { kind: 'top', stat: 'gehalten', min: 4, text: (name, n) => `${name} trotzt ${n} Windstößen.` },
];

export class RoosterLogic extends SoloRules<'gepustet' | 'oben' | 'gehalten'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly climbers: readonly Climber[];
  /** Kraft des Hahns. */
  power = 1;
  windingSince: number | null = null;
  /** Letzter Stoß oder letzte Finte (Ansicht). */
  gustAt = -9;
  gust = 0;
  /** Ereignisse aus Eingaben; der nächste Schritt gibt sie weiter. */
  private readonly pending: RoosterEvent[] = [];

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number, solo?: Slot) {
    super(slots, rng, timeLimitMs, solo);
    this.climbers = this.rest.map((slot) => ({
      ...{ slot, height: rng.next() * 0.1, power: 1, wants: false, clinging: false },
      ...{ slideUntil: 0, slideFrom: 0, slideTo: 0, safeUntil: 0, topUntil: 0 },
    }));
  }

  climber(slot: Slot): Climber | undefined {
    return this.climbers.find((who) => who.slot === slot);
  }

  get strength(): number {
    if (this.windingSince === null) return 0;
    return Math.min(1, (this.clock.time - this.windingSince) / ROOSTER_RULES.windS);
  }

  slides(who: Climber): boolean {
    return this.clock.time < who.slideUntil;
  }

  isUp(who: Climber): boolean {
    return this.clock.time < who.topUntil;
  }

  press(slot: Slot): null {
    const who = this.climber(slot);
    if (who) who.wants = true;
    if (slot !== this.solo || this.windingSince !== null || this.power < ROOSTER_RULES.gustCost)
      return null;
    this.windingSince = this.clock.time;
    this.pending.push({ type: 'wind' });
    return null;
  }

  release(slot: Slot): null {
    const who = this.climber(slot);
    if (who) who.wants = false;
    if (slot === this.solo) this.pending.push(...this.flap());
    return null;
  }

  private flap(): RoosterEvent[] {
    const R = ROOSTER_RULES;
    if (this.windingSince === null) return [];
    const now = this.clock.time;
    const { strength } = this;
    const held = now - this.windingSince;
    this.windingSince = null;
    if (held < R.feintS) return [{ type: 'feint' }];
    this.power = Math.max(0, this.power - R.gustCost);
    this.gustAt = now;
    this.gust = strength;
    const events: RoosterEvent[] = [];
    for (const who of this.climbers) {
      if (this.slides(who) || this.isUp(who) || now < who.safeUntil || who.height < 0.08) continue;
      if (who.clinging) {
        this.tally.count(who.slot, 'gehalten');
        events.push({ type: 'held', who });
        continue;
      }
      const points = this.perRival(R.blown);
      who.slideFrom = who.height;
      who.slideTo = Math.max(0, who.height - R.blow[0] - (R.blow[1] - R.blow[0]) * strength);
      who.slideUntil = now + R.slideS;
      who.safeUntil = who.slideUntil + R.safeS;
      this.board.add(this.solo, points);
      this.tally.count(this.solo, 'gepustet');
      events.push({ type: 'blown', who, points });
    }
    const count = events.filter(({ type }) => type === 'blown').length;
    return [{ type: 'gust', strength, count }, ...events];
  }

  step(dt: number): RoosterEvent[] {
    if (this.finished) return [];
    const events = this.pending.splice(0);
    const R = ROOSTER_RULES;
    this.clock.tick(dt);
    if (this.windingSince === null)
      this.power = Math.min(1, this.power + this.perRival(R.rest) * dt);
    else this.power = Math.max(0, this.power - R.holdCost * dt);
    // Geht ihm beim Schwungholen die Puste aus, verpufft der Stoß.
    if (this.windingSince !== null && this.power <= 0) {
      this.windingSince = null;
      events.push({ type: 'feint' });
    }
    for (const who of this.climbers) this.climb(who, dt, events);
    return events;
  }

  private climb(who: Climber, dt: number, events: RoosterEvent[]): void {
    const R = ROOSTER_RULES;
    const now = this.clock.time;
    if (this.slides(who)) {
      const share = 1 - (who.slideUntil - now) / R.slideS;
      who.height = who.slideFrom + (who.slideTo - who.slideFrom) * share;
      who.clinging = false;
      return;
    }
    if (who.topUntil > 0) {
      if (this.isUp(who)) return;
      Object.assign(who, { topUntil: 0, height: 0, power: 1 });
    }
    const was = who.clinging;
    who.clinging = who.wants && who.power > (was ? 0 : R.clingMin);
    if (who.clinging) {
      who.power = Math.max(0, who.power - R.clingCost * dt);
      return;
    }
    if (was && who.wants) events.push({ type: 'tired', who });
    who.power = Math.min(1, who.power + R.clingRest * dt);
    who.height += this.perRival(R.climb) * dt;
    if (who.height < 1) return;
    const points = this.perRival(R.top);
    who.height = 1;
    who.topUntil = now + R.topS;
    this.board.add(who.slot, points);
    this.tally.count(who.slot, 'oben');
    events.push({ type: 'top', who, points });
  }
}
