/**
 * Logik von Kaktus-Darts (rein, MG-065): Eine Scheibe mit fünf Farben zu je drei Feldern dreht
 * sich. Jeder wirft von seiner Seite immer auf dieselbe Stelle am Rand. Ein steckender Stachel
 * besetzt das Feld bis zur Wertung: Wer in einer Farbe zwei von drei Feldern hat, bekommt ihre Punkte. Die
 * Stacheln sind knapp: Wer blind wirft, trifft besetzte Felder und hat sie umsonst verbraucht.
 */
import { Flights, MatchRules, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

const TURN = Math.PI * 2;

export const KAKTUS_RULES = {
  zones: 5,
  perZone: 3,
  /** So viele Felder einer Farbe braucht man. */
  majority: 2,
  /** Punkte der Farben, je Runde neu gemischt. */
  values: [2, 3, 4, 5, 7],
  rounds: 3,
  /** Stacheln je Runde. */
  spikes: 4,
  /** Eine Runde endet, wenn alle Stacheln geworfen sind, spätestens nach dieser Zeit. */
  roundS: 11,
  /** Die Wertung geht Farbe für Farbe durch, danach kommt die nächste Scheibe. */
  zoneS: 0.4,
  pauseS: 0.7,
  /** Drehtempo (Radiant/s) und wann es wechselt. */
  spin: [0.8, 1.25],
  changeS: [3.2, 5.5],
  flightS: 0.24,
  restS: 1.5,
  /** Besetztes Feld getroffen: Der Stachel pikst einen selbst. */
  ouchS: 2,
} as const;

export const FIELDS = KAKTUS_RULES.zones * KAKTUS_RULES.perZone;

export interface Darter {
  readonly slot: Slot;
  /** Stelle am Rand (Radiant, 0 = rechts, gegen den Uhrzeigersinn), auf die alle Würfe gehen. */
  readonly side: number;
  spikes: number;
  readyAt: number;
  ouchUntil: number;
}

export interface KaktusEvent {
  readonly type: 'throw' | 'stick' | 'ouch' | 'full' | 'zone' | 'round';
  readonly slot?: Slot;
  readonly field?: number;
  readonly zone?: number;
}

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'aua', min: 2, text: (name, n) => `${name} pikst sich ${n}× selbst.` },
  { kind: 'top', stat: 'farben', min: 3, text: (name, n) => `${name} erobert ${n} Farben.` },
  { kind: 'top', stat: 'komplett', text: (name) => `${name} besetzt eine Farbe ganz allein.` },
];

const wrap = (angle: number) => ((angle % TURN) + TURN) % TURN;

export class KaktusLogic extends MatchRules<'aua' | 'farben' | 'komplett'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly darters: Darter[];
  readonly flights = new Flights<object>();
  /** Wem steckt ein Stachel in welchem Feld? */
  owners: (Slot | null)[] = Array.from({ length: FIELDS }, () => null);
  values: number[] = [];
  round = 1;
  /** Drehwinkel der Scheibe und Tempo mit Richtung. */
  angle = 0;
  spin = 0;
  phase: 'werfen' | 'wertung' | 'ende' = 'werfen';
  /** Ende der Runde bzw. der Wertung. */
  phaseEndsAt: number = KAKTUS_RULES.roundS;
  /** Gewinner je Farbe während der Wertung. */
  winners: (Slot | null)[] = [];
  private changeAt = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    // Vier Ecken; zu zweit und zu dritt möglichst weit auseinander.
    const sides = slots.length === 2 ? [1, 0] : slots.length === 3 ? [1, 0, 2.5] : [1, 0, 3, 2];
    this.darters = slots.map((slot, index) => {
      const side = Math.PI / 4 + ((sides[index] ?? 0) * Math.PI) / 2;
      return { slot, side, spikes: KAKTUS_RULES.spikes, readyAt: 0, ouchUntil: 0 };
    });
    this.shuffle();
    this.changeSpin();
  }

  override get finished(): boolean {
    return super.finished || this.phase === 'ende';
  }

  darter(slot: Slot): Darter | undefined {
    return this.darters.find((who) => who.slot === slot);
  }

  /** Feld, das `inS` Sekunden später an der Stelle `side` vorbeikommt. */
  fieldAt(side: number, inS = 0): number {
    const angle = this.angle + this.spin * inS;
    return Math.floor((wrap(side - angle) / TURN) * FIELDS) % FIELDS;
  }

  zoneOf(field: number): number {
    return Math.floor(field / KAKTUS_RULES.perZone);
  }

  /** Stacheln eines Platzes in einer Farbe. */
  held(slot: Slot, zone: number): number {
    return this.owners.filter((owner, field) => owner === slot && this.zoneOf(field) === zone)
      .length;
  }

  throwSpike(slot: Slot): KaktusEvent | null {
    const who = this.darter(slot);
    const now = this.clock.time;
    if (!who || this.phase !== 'werfen' || now < who.readyAt) return null;
    if (who.spikes <= 0) return null;
    who.spikes--;
    who.readyAt = now + KAKTUS_RULES.restS;
    this.flights.launch(slot, now, KAKTUS_RULES.flightS, {});
    return { type: 'throw', slot };
  }

  step(dt: number): KaktusEvent[] {
    if (this.finished) return [];
    const events: KaktusEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    if (this.phase === 'werfen') {
      this.angle += this.spin * dt;
      if (now >= this.changeAt) this.changeSpin();
    }
    for (const { slot } of this.flights.land(now)) this.land(slot, now, events);
    if (this.phase === 'werfen') {
      const done = this.flights.list.length === 0 && this.darters.every((who) => who.spikes === 0);
      if (done || now >= this.phaseEndsAt) {
        this.phase = 'wertung';
        this.phaseEndsAt = now + KAKTUS_RULES.pauseS;
        events.push({ type: 'full' });
      }
    } else if (now >= this.phaseEndsAt) {
      if (this.winners.length < KAKTUS_RULES.zones) this.scoreZone(now, events);
      else this.nextRound(now, events);
    }
    return events;
  }

  private land(slot: Slot, now: number, events: KaktusEvent[]): void {
    const who = this.darter(slot);
    if (!who || this.phase !== 'werfen') return;
    const field = this.fieldAt(who.side);
    if (this.owners[field] === null) {
      this.owners[field] = slot;
      events.push({ type: 'stick', slot, field });
      return;
    }
    who.ouchUntil = who.readyAt = now + KAKTUS_RULES.ouchS;
    this.tally.count(slot, 'aua');
    events.push({ type: 'ouch', slot, field });
  }

  /** Wertet die nächste Farbe: Nur die Mehrheit der Felder zählt. */
  private scoreZone(now: number, events: KaktusEvent[]): void {
    const R = KAKTUS_RULES;
    const zone = this.winners.length;
    const winner = this.slots.find((slot) => this.held(slot, zone) >= R.majority) ?? null;
    this.winners.push(winner);
    this.phaseEndsAt = now + (this.winners.length === R.zones ? R.pauseS * 1.4 : R.zoneS);
    if (winner !== null) {
      this.board.add(winner, this.values[zone] ?? 1);
      this.tally.count(winner, 'farben');
      if (this.held(winner, zone) === R.perZone) this.tally.count(winner, 'komplett');
    }
    events.push({ type: 'zone', zone, ...(winner === null ? {} : { slot: winner }) });
  }

  private nextRound(now: number, events: KaktusEvent[]): void {
    if (this.round >= KAKTUS_RULES.rounds) {
      this.phase = 'ende';
      return;
    }
    this.round++;
    this.phase = 'werfen';
    this.phaseEndsAt = now + KAKTUS_RULES.roundS;
    this.owners = this.owners.map(() => null);
    this.winners = [];
    for (const who of this.darters) who.spikes = KAKTUS_RULES.spikes;
    this.shuffle();
    this.changeSpin();
    events.push({ type: 'round' });
  }

  private shuffle(): void {
    const rest: number[] = [...KAKTUS_RULES.values];
    const all = [...rest];
    this.values = all.map(() => rest.splice(Math.floor(this.rng.next() * rest.length), 1)[0] ?? 1);
  }

  private changeSpin(): void {
    const between = ([low, high]: readonly [number, number]) =>
      low + this.rng.next() * (high - low);
    const way = this.rng.next() < 0.6 ? -Math.sign(this.spin || 1) : Math.sign(this.spin || 1);
    this.spin = way * between(KAKTUS_RULES.spin);
    this.changeAt = this.clock.time + between(KAKTUS_RULES.changeS);
  }
}
