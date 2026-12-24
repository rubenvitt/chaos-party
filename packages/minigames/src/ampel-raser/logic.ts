/**
 * Logik von Ampel-Raser (rein, MG-043): eine Ampel für alle, vier Bobbycars auf Bahnen. Gas wirkt
 * bei Grün normal und bei Gelb als Turbo; bremsen dauert. Kurz nach dem Umschalten blitzt es
 * jeden, der noch rollt.
 */
import { MatchRules, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const AMPEL_RULES = {
  course: 120,
  greenS: [1.5, 2.9],
  yellowS: [0.75, 1.9],
  redS: [1.1, 1.8],
  speed: { green: 6, yellow: 10.5, red: 6 },
  accel: { green: 9, yellow: 14, red: 9 },
  brake: 17,
  /** So lange nach dem Umschalten auf Rot ist die Kamera noch blind. */
  graceS: 0.28,
  /** Schneller heißt „rollt noch“. */
  rolling: 0.8,
  setback: 7,
  stunS: 0.9,
  /** Windschatten: Wer hinten liegt, fährt bis zu diesem Anteil schneller. */
  draft: 0.1,
  draftM: 15,
} as const;

export type Light = 'green' | 'yellow' | 'red';

export interface Racer {
  readonly slot: Slot;
  distance: number;
  speed: number;
  gas: boolean;
  stunUntil: number;
  /** Meter bei Gelb (für die Höhepunkte). */
  turbo: number;
}

export type AmpelEvent =
  | { readonly type: 'light'; readonly light: Light }
  | { readonly type: 'flash' | 'finish'; readonly slot: Slot };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'blitz', min: 2, text: (name, n) => `${name} wird ${n}× geblitzt.` },
  { kind: 'top', stat: 'turbo', min: 25, text: (name, n) => `${name} rast ${n} m bei Gelb.` },
];

export class AmpelLogic extends MatchRules<'blitz'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly racers: Racer[];
  light: Light = 'green';
  /** Nummer der laufenden Ampelphase und seit wann sie leuchtet. */
  phase = 0;
  since = 0;
  winner: Slot | null = null;
  private until: number;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.until = this.pick(AMPEL_RULES.greenS);
    this.racers = slots.map((slot) => {
      return { slot, distance: 0, speed: 0, gas: false, stunUntil: 0, turbo: 0 };
    });
  }

  override get finished(): boolean {
    return this.winner !== null || super.finished;
  }

  racer(slot: Slot): Racer | undefined {
    return this.racers.find((racer) => racer.slot === slot);
  }

  protected override facts() {
    return { turbo: (slot: Slot) => Math.round(this.racer(slot)?.turbo ?? 0) };
  }

  gas(slot: Slot, on: boolean): null {
    const racer = this.racer(slot);
    if (racer) racer.gas = on;
    return null;
  }

  step(dt: number): AmpelEvent[] {
    if (this.finished) return [];
    const events: AmpelEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    if (now >= this.until) events.push(this.change(now));
    const lead = Math.max(...this.racers.map((racer) => racer.distance));
    for (const racer of this.racers) this.drive(racer, lead, dt, now, events);
    return events;
  }

  private drive(racer: Racer, lead: number, dt: number, now: number, events: AmpelEvent[]): void {
    const R = AMPEL_RULES;
    const { slot } = racer;
    const pull = 1 + R.draft * Math.min(1, (lead - racer.distance) / R.draftM);
    const target = racer.gas && now >= racer.stunUntil ? R.speed[this.light] * pull : 0;
    const change = (racer.speed < target ? R.accel[this.light] : R.brake) * dt;
    racer.speed += Math.max(-change, Math.min(change, target - racer.speed));
    racer.distance += racer.speed * dt;
    if (this.light === 'yellow') racer.turbo += racer.speed * dt;
    const caught = this.light === 'red' && now >= this.since + R.graceS && racer.speed > R.rolling;
    if (caught) {
      racer.speed = 0;
      racer.distance = Math.max(0, racer.distance - R.setback);
      racer.stunUntil = now + R.stunS;
      this.tally.count(slot, 'blitz');
      events.push({ type: 'flash', slot });
    }
    if (racer.distance >= R.course && this.winner === null) {
      this.winner = slot;
      events.push({ type: 'finish', slot });
    }
    const limit = R.course - (slot === this.winner ? 0 : 1);
    this.board.set(slot, Math.min(limit, Math.floor(racer.distance)));
  }

  private change(now: number): AmpelEvent {
    const R = AMPEL_RULES;
    this.phase++;
    this.since = now;
    this.light = this.light === 'green' ? 'yellow' : this.light === 'yellow' ? 'red' : 'green';
    const length = { green: R.greenS, yellow: R.yellowS, red: R.redS }[this.light];
    this.until = now + this.pick(length);
    return { type: 'light', light: this.light };
  }

  private pick([min, max]: readonly [number, number]): number {
    return min + this.rng.next() * (max - min);
  }
}
