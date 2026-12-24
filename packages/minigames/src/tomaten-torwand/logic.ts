/**
 * Logik von Tomaten-Torwand (rein, MG-066): sechs Münder in einer Wand. Die Lippen zucken, dann
 * geht der Mund auf, manchmal nur zum Schein. Tomaten fliegen gut eine halbe Sekunde, man wirft
 * also auf das Zucken. Gewertet wird, wie weit der Mund beim Eintreffen offen steht.
 */
import {
  Flights,
  LagTrim,
  MatchRules,
  type Flight,
  type HighlightRule,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const TORWAND_RULES = {
  cols: 3,
  rows: 2,
  /** Stick: ab hier wandert die Marke, bei gehaltenem Stick wiederholt. */
  threshold: 0.55,
  repeatS: 0.26,
  flightS: 0.5,
  restS: 0.6,
  twitchS: 0.75,
  openS: 0.3,
  holdS: [0.45, 0.95],
  /** Bester Moment nach dem Öffnen; daran lernt der Ausgleich für langsame Leitungen. */
  idealS: 0.2,
  closeS: 0.3,
  /** So lange ist ein Mund zu, bevor er wieder zuckt. */
  idleS: [1.4, 4.4],
  /** Anteil der Finten und wie weit sie aufgehen. */
  fakeShare: 0.28,
  fakeOpen: 0.45,
  /** Ab so viel Öffnung volle bzw. halbe Punkte. */
  wide: 0.72,
  half: 0.22,
  widePoints: 3,
  halfPoints: 1,
  /** Anteil der goldenen Münder (nie Finten): so viele Punkte extra, wenn sie weit offen sind. */
  goldShare: 0.2,
  goldBonus: 4,
  /** Kurz nach dem ersten Treffer passen noch weitere Tomaten hinein. */
  shareS: 0.42,
  chewS: 1.3,
  splatS: 1.1,
} as const;

export const MOUTHS = TORWAND_RULES.cols * TORWAND_RULES.rows;

export interface Mouth {
  readonly id: number;
  /** Beginn und Ende des Zyklus: zucken, öffnen, offen, schließen. */
  twitchAt: number;
  holdS: number;
  fake: boolean;
  gold: boolean;
  /** Kaut seit (−1 = nicht). */
  fedAt: number;
}

export interface Shooter {
  readonly slot: Slot;
  mouth: number;
  stickX: number;
  stickY: number;
  moveAt: number;
  readyAt: number;
  /** Mit Tomate im Gesicht bis. */
  splatUntil: number;
}

export interface TorwandEvent {
  readonly type: 'move' | 'throw' | 'wide' | 'half' | 'spat' | 'late';
  readonly slot: Slot;
  readonly mouth: number;
}

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'gesicht', min: 2, text: (name, n) => `${name} trägt ${n}× Tomate.` },
  { kind: 'top', stat: 'weit', min: 4, text: (name, n) => `${name} füttert ${n} offene Münder.` },
  { kind: 'top', stat: 'finte', min: 2, text: (name) => `${name} fällt auf jede Finte rein.` },
];

export class TorwandLogic extends MatchRules<'gesicht' | 'weit' | 'finte'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly shooters: Shooter[];
  readonly mouths: Mouth[];
  /** Gleicht langsame Leitungen aus: Deren Tomaten fliegen um so viel kürzer. */
  readonly lag = new LagTrim();
  readonly flights = new Flights<{ readonly mouth: number }>();

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.shooters = slots.map((slot, index) => {
      const still = { stickX: 0, stickY: 0, moveAt: 0, readyAt: 0, splatUntil: 0 };
      return { slot, mouth: [0, 2, 3, 5][index] ?? 0, ...still };
    });
    this.mouths = Array.from({ length: MOUTHS }, (_, id) => {
      const mouth = { id, twitchAt: 0, holdS: 0, fake: false, gold: false, fedAt: -1 };
      this.rest(mouth, id * 0.25);
      return mouth;
    });
  }

  shooter(slot: Slot): Shooter | undefined {
    return this.shooters.find((who) => who.slot === slot);
  }

  /** Dauer vom Zucken bis zum Schließen. */
  private cycle(mouth: Mouth): number {
    const { closeS, openS, twitchS } = TORWAND_RULES;
    return twitchS + openS + mouth.holdS + closeS;
  }

  isTwitching(mouth: Mouth): boolean {
    const since = this.clock.time - mouth.twitchAt;
    return since >= 0 && since < TORWAND_RULES.twitchS && mouth.fedAt < 0;
  }

  isChewing(mouth: Mouth): boolean {
    return mouth.fedAt >= 0;
  }

  /** Öffnung 0 … 1 (in `inS` Sekunden, ohne Fütterung). */
  opening(mouth: Mouth, inS = 0): number {
    const { closeS, fakeOpen, openS, twitchS } = TORWAND_RULES;
    const since = this.clock.time + inS - mouth.twitchAt - twitchS;
    const share = Math.min(1, since / openS, (openS + mouth.holdS + closeS - since) / closeS);
    return Math.max(0, share) * (mouth.fake ? fakeOpen : 1);
  }

  setStick(slot: Slot, x: number, y: number): null {
    const who = this.shooter(slot);
    if (!who) return null;
    who.stickX = x;
    who.stickY = y;
    // Loslassen gibt den nächsten Schritt sofort frei.
    if (Math.max(Math.abs(x), Math.abs(y)) < TORWAND_RULES.threshold) who.moveAt = 0;
    return null;
  }

  throwTomato(slot: Slot): TorwandEvent | null {
    const who = this.shooter(slot);
    const now = this.clock.time;
    if (!who || this.finished || now < who.readyAt) return null;
    who.readyAt = now + TORWAND_RULES.restS;
    const { flightS, idealS, openS, twitchS } = TORWAND_RULES;
    this.flights.launch(slot, now, flightS - this.lag.of(slot), { mouth: who.mouth });
    const mouth = this.mouths[who.mouth];
    if (mouth) this.lag.learn(slot, now, mouth.twitchAt + twitchS + openS + idealS - flightS);
    return { type: 'throw', slot, mouth: who.mouth };
  }

  step(dt: number): TorwandEvent[] {
    if (this.finished) return [];
    const events: TorwandEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    for (const who of this.shooters) if (this.move(who, now)) events.push(this.moved(who));
    for (const flight of this.flights.land(now)) events.push(this.land(flight, now));
    for (const mouth of this.mouths) {
      const chewed = mouth.fedAt >= 0 && now >= mouth.fedAt + TORWAND_RULES.chewS;
      if (chewed || (mouth.fedAt < 0 && now >= mouth.twitchAt + this.cycle(mouth))) {
        this.rest(mouth, 0);
      }
    }
    return events;
  }

  private moved({ mouth, slot }: Shooter): TorwandEvent {
    return { type: 'move', slot, mouth };
  }

  private move(who: Shooter, now: number): boolean {
    const { cols, repeatS, rows, threshold } = TORWAND_RULES;
    const { stickX, stickY } = who;
    if (now < who.moveAt || now < who.splatUntil) return false;
    const sideways = Math.abs(stickX) >= Math.abs(stickY);
    if (Math.abs(sideways ? stickX : stickY) < threshold) return false;
    const col = (who.mouth % cols) + (sideways ? Math.sign(stickX) : 0);
    // Reihe 0 ist unten.
    const row = Math.floor(who.mouth / cols) + (sideways ? 0 : Math.sign(stickY));
    if (col < 0 || col >= cols || row < 0 || row >= rows) return false;
    who.mouth = row * cols + col;
    who.moveAt = now + repeatS;
    return true;
  }

  private land(flight: Flight & { mouth: number }, now: number): TorwandEvent {
    const R = TORWAND_RULES;
    const { mouth: id, slot } = flight;
    const mouth = this.mouths[id];
    const who = this.shooter(slot);
    if (!mouth || !who) return { type: 'late', slot, mouth: id };
    if (mouth.fedAt >= 0 && now > mouth.fedAt + R.shareS) return { type: 'late', slot, mouth: id };
    const open = this.opening(mouth);
    if (open < R.half) {
      who.splatUntil = who.readyAt = now + R.splatS;
      this.tally.count(slot, 'gesicht');
      return { type: 'spat', slot, mouth: id };
    }
    if (mouth.fedAt < 0) mouth.fedAt = now;
    const wide = open >= R.wide;
    this.board.add(slot, wide ? R.widePoints + (mouth.gold ? R.goldBonus : 0) : R.halfPoints);
    if (wide) this.tally.count(slot, 'weit');
    else if (mouth.fake) this.tally.count(slot, 'finte');
    return { type: wide ? 'wide' : 'half', slot, mouth: id };
  }

  private rest(mouth: Mouth, extra: number): void {
    const { fakeShare, goldShare, holdS, idleS } = TORWAND_RULES;
    const between = ([low, high]: readonly [number, number]) =>
      low + this.rng.next() * (high - low);
    mouth.fedAt = -1;
    mouth.twitchAt = this.clock.time + between(idleS) + extra;
    const kind = this.rng.next();
    mouth.fake = kind < fakeShare;
    mouth.gold = kind > 1 - goldShare;
    mouth.holdS = between(holdS) * (mouth.fake ? 0.4 : 1);
  }
}
