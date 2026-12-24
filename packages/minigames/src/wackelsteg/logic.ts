/**
 * Logik von Wackelsteg (rein, MG-212): Jeder Steg ist eine gedämpfte Feder. Ein Kürbis bringt Gewicht
 * und einen Stoß, das Durchhängen samt Schwung darf die Grenze nicht erreichen. Wer rechtzeitig
 * wartet, bis das Wippen passt, bekommt mehr auf den Steg.
 */
import { MatchRules, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const STEG_RULES = {
  /** Federung: Eigenfrequenz (rad/s) und Dämpfung (1/s). */
  omega: 5.2,
  damping: 0.85,
  /** Ruhelage je Kürbis und Stoß nach unten beim Aufsetzen. */
  sag: 0.082,
  kick: 0.62,
  /** Bei diesem Durchhang bricht der Steg. */
  limit: 1,
  waitS: 0.35,
  harvestS: 2.4,
  clearS: 0.7,
  brokenS: 2.1,
  /** Ein Bruch schickt Wellen zu den Nachbarn. */
  wave: 1.1,
  duckS: [7, 11],
  duckWarnS: 1.8,
  duckKick: 1.5,
  duckStayS: 1.6,
  finaleS: 12,
} as const;
const R = STEG_RULES;

export interface Jetty {
  readonly slot: Slot;
  pumpkins: number;
  /** Durchhang (0 = gerade, 1 = Bruch) und Tempo nach unten. */
  dip: number;
  rate: number;
  lastAt: number;
  readyAt: number;
  brokenUntil: number;
}

export type StegEvent =
  | { readonly type: 'pumpkin' | 'whole'; readonly jetty: Jetty }
  | { readonly type: 'harvest'; readonly jetty: Jetty; readonly n: number; readonly points: number }
  | { readonly type: 'break'; readonly jetty: Jetty; readonly n: number }
  | { readonly type: 'duckwarn' | 'duck'; readonly to: Slot };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'bruch', min: 2, text: (name, n) => `${name} versenkt ${n} Stege.` },
  {
    kind: 'top',
    stat: 'ernte',
    min: 7,
    text: (name, n) => `${name} erntet ${n} Kürbisse auf einen Schlag.`,
  },
  { kind: 'top', stat: 'ente', min: 2, text: (name) => `${name} ist der Liebling der Ente.` },
];

/** Punkte für `n` Kürbisse auf einmal. */
export const ernte = (n: number) => (n * (n + 1)) / 2;

export class StegLogic extends MatchRules<'bruch' | 'ernte' | 'ente'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly jetties: Jetty[];
  /** Die Ente im Anflug oder auf dem Steg. */
  duck: { readonly to: Slot; readonly landsAt: number; landed: boolean } | null = null;
  private duckAt: number;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, R.finaleS);
    this.jetties = slots.map((slot) => {
      return { slot, pumpkins: 0, dip: 0, rate: 0, lastAt: 0, readyAt: 0, brokenUntil: 0 };
    });
    this.duckAt = this.between(R.duckS);
  }

  jetty(slot: Slot): Jetty | undefined {
    return this.jetties.find((jetty) => jetty.slot === slot);
  }

  /** 0–1: wie bald geerntet wird. */
  ripe(jetty: Jetty): number {
    if (jetty.pumpkins === 0) return 0;
    return Math.min(1, (this.clock.time - jetty.lastAt) / R.harvestS);
  }

  /** Tiefster Punkt der nächsten Schwingung, wenn jetzt ein Kürbis dazukäme (`add` = 1) oder nicht. */
  deepest(jetty: Jetty, add: number): number {
    const rest = (jetty.pumpkins + add) * R.sag;
    const rate = jetty.rate + add * R.kick;
    const swing = Math.hypot(jetty.dip - rest, rate / R.omega);
    return rest + swing * 0.92;
  }

  add(slot: Slot): StegEvent | null {
    const jetty = this.jetty(slot);
    const now = this.clock.time;
    if (!jetty || this.finished || jetty.brokenUntil > 0 || now < jetty.readyAt) return null;
    jetty.pumpkins++;
    jetty.rate += R.kick;
    jetty.lastAt = now;
    jetty.readyAt = now + R.waitS;
    return { type: 'pumpkin', jetty };
  }

  step(dt: number): StegEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: StegEvent[] = [];
    this.fly(now, events);
    for (const jetty of this.jetties) {
      if (jetty.brokenUntil > 0) {
        if (now < jetty.brokenUntil) continue;
        Object.assign(jetty, { brokenUntil: 0, dip: 0, rate: 0 });
        events.push({ type: 'whole', jetty });
      }
      this.swing(jetty, dt);
      if (jetty.dip >= R.limit) {
        this.snap(jetty, now, events);
      } else if (jetty.pumpkins > 0 && (this.ripe(jetty) >= 1 || this.clock.expired)) {
        events.push(this.harvest(jetty, now));
      }
    }
    return events;
  }

  private swing(jetty: Jetty, dt: number): void {
    const pull = (jetty.pumpkins * R.sag - jetty.dip) * R.omega ** 2;
    jetty.rate += (pull - jetty.rate * R.damping * 2) * dt;
    jetty.dip += jetty.rate * dt;
  }

  private snap(jetty: Jetty, now: number, events: StegEvent[]): void {
    events.push({ type: 'break', jetty, n: jetty.pumpkins });
    Object.assign(jetty, { pumpkins: 0, brokenUntil: now + R.brokenS, rate: 0 });
    this.tally.count(jetty.slot, 'bruch');
    const at = this.jetties.indexOf(jetty);
    for (const side of [at - 1, at + 1]) {
      const other = this.jetties[side];
      if (other?.brokenUntil === 0) other.rate += R.wave;
    }
  }

  private harvest(jetty: Jetty, now: number): StegEvent {
    const { slot, pumpkins: n } = jetty;
    const points = ernte(n) * (this.clock.finale ? 2 : 1);
    this.board.add(slot, points);
    this.tally.peak(slot, 'ernte', n);
    Object.assign(jetty, { pumpkins: 0, readyAt: now + R.clearS });
    return { type: 'harvest', jetty, n, points };
  }

  private fly(now: number, events: StegEvent[]): void {
    const { duck } = this;
    if (!duck) {
      if (now < this.duckAt) return;
      const full = Math.max(...this.jetties.map(({ pumpkins }) => pumpkins));
      if (full < 2) return;
      const to = this.rng.pick(this.jetties.filter(({ pumpkins }) => pumpkins === full)).slot;
      this.duck = { to, landsAt: now + R.duckWarnS, landed: false };
      events.push({ type: 'duckwarn', to });
      return;
    }
    if (!duck.landed && now >= duck.landsAt) {
      duck.landed = true;
      const jetty = this.jetty(duck.to);
      if (jetty?.brokenUntil === 0) jetty.rate += R.duckKick;
      this.tally.count(duck.to, 'ente');
      events.push({ type: 'duck', to: duck.to });
    }
    if (now < duck.landsAt + R.duckStayS) return;
    this.duck = null;
    this.duckAt = now + this.between(R.duckS);
  }

  private between([min, max]: readonly [number, number]): number {
    return min + this.rng.next() * (max - min);
  }
}
