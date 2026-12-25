/**
 * Logik von Schnecken-Post (rein, MG-152): runder Postplatz im Garten, vier Kästen am Rand, Briefe
 * dazwischen. Drüberlaufen nimmt mit, am passenden Kasten fällt alles mit diesem Stempel hinein.
 * Schnecken kriechen vom nächsten Verfolger weg und halten es auf dem Stapel nur kurz aus.
 */
import {
  MatchRules,
  clampToBounds,
  createWalker,
  distance,
  polar,
  randomInBounds,
  resolveBumps,
  setWalkerStick,
  stationAt,
  stepWalker,
  type HighlightRule,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const POST_RULES = {
  radius: 7,
  walk: { speed: 4.6, dashFactor: 1, dashS: 0, dashCooldownS: 1 },
  body: { bodyRadius: 0.45, knockback: 0, stunS: 0 },
  boxRing: 6.2,
  boxReach: 1.6,
  pick: 1,
  /** Mehr passt nicht auf den Stapel. */
  stack: 3,
  mail: 12,
  spareS: 0.35,
  /** Jeder dritte Brief ist eine Schnecke; so schnell kriecht sie, so weit sieht sie. */
  snailShare: 0.34,
  crawl: 2.9,
  shy: 2.6,
  /** So lange bleibt eine Schnecke auf dem Stapel (s). */
  slipS: 3.6,
  snail: 3,
  goal: 26,
} as const;

const R = POST_RULES;
export const YARD = { kind: 'circle', radius: R.radius } as const;
/** Vier Kästen in den Ecken, je ein Stempel (0 … 3). */
export const BOXES = [0, 1, 2, 3].map((stamp) => ({
  ...polar((stamp / 4) * Math.PI * 2 + Math.PI / 4, R.boxRing),
  stamp,
}));

export interface Mail {
  readonly id: number;
  readonly stamp: number;
  readonly snail: boolean;
  x: number;
  z: number;
  heading: number;
  /** Bis dahin lässt sie sich nicht (wieder) aufheben. */
  restUntil: number;
}

export interface Carried {
  readonly mail: Mail;
  readonly since: number;
}

export interface Carrier extends WalkerState {
  readonly slot: Slot;
  stack: Carried[];
}

export interface PostEvent {
  readonly type: 'pick' | 'slip' | 'post' | 'won';
  readonly slot: Slot;
  readonly x: number;
  readonly z: number;
  readonly points: number;
}

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'schnecke', min: 3, text: (n, c) => `${n} stellt ${c} Schnecken zu.` },
  { kind: 'top', stat: 'weg', min: 2, text: (n, c) => `${n} verliert ${c}× eine Schnecke.` },
];

export class PostLogic extends MatchRules<'schnecke' | 'weg'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly carriers: Carrier[];
  readonly mail: Mail[] = [];
  winner: Slot | null = null;
  private serial = 0;
  private nextAt = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.carriers = slots.map((slot, index) => {
      const at = polar((index / slots.length) * Math.PI * 2, 1.6);
      return { ...createWalker(at.x, at.z, Math.atan2(at.x, at.z)), slot, stack: [] };
    });
    while (this.mail.length < R.mail) this.arrive();
  }

  override get finished(): boolean {
    return this.winner !== null || super.finished;
  }

  carrier(slot: Slot): Carrier | undefined {
    return this.carriers.find((carrier) => carrier.slot === slot);
  }

  steer(slot: Slot, x: number, y: number): null {
    const carrier = this.carrier(slot);
    if (carrier) setWalkerStick(carrier, x, y);
    return null;
  }

  step(dt: number): PostEvent[] {
    if (this.finished) return [];
    const events: PostEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    if (this.mail.length < R.mail && now >= this.nextAt) this.arrive();
    for (const carrier of this.carriers) stepWalker(carrier, dt, now, R.walk, YARD);
    resolveBumps(this.carriers, now, R.body, YARD);
    for (const mail of this.mail) if (mail.snail) this.crawl(mail, dt);
    for (const carrier of this.carriers) {
      this.pick(carrier, events);
      this.post(carrier, events);
      this.slip(carrier, events);
    }
    return events;
  }

  /** Kriecht vor dem nächsten Verfolger davon, am Rand entlang statt hinaus. */
  private crawl(mail: Mail, dt: number): void {
    const near = stationAt(this.carriers, mail, R.shy);
    if (!near) return;
    const wanted = Math.atan2(mail.x - near.x, mail.z - near.z);
    const turn = Math.atan2(Math.sin(wanted - mail.heading), Math.cos(wanted - mail.heading));
    mail.heading += Math.max(-3 * dt, Math.min(3 * dt, turn));
    const x = mail.x + Math.sin(mail.heading) * R.crawl * dt;
    const z = mail.z + Math.cos(mail.heading) * R.crawl * dt;
    Object.assign(mail, clampToBounds(x, z, { kind: 'circle', radius: R.radius - 0.5 }));
  }

  private pick(carrier: Carrier, events: PostEvent[]): void {
    if (carrier.stack.length >= R.stack) return;
    const now = this.clock.time;
    const index = this.mail.findIndex(
      (mail) => now >= mail.restUntil && distance(mail, carrier) < R.pick,
    );
    const mail = this.mail[index];
    if (!mail) return;
    this.mail.splice(index, 1);
    this.nextAt = Math.max(this.nextAt, now + R.spareS);
    carrier.stack.push({ mail, since: now });
    events.push({ type: 'pick', slot: carrier.slot, x: mail.x, z: mail.z, points: 0 });
  }

  private post(carrier: Carrier, events: PostEvent[]): void {
    const box = stationAt(BOXES, carrier, R.boxReach);
    if (!box) return;
    const fits = carrier.stack.filter(({ mail }) => mail.stamp === box.stamp);
    if (fits.length === 0) return;
    carrier.stack = carrier.stack.filter((item) => !fits.includes(item));
    const { slot } = carrier;
    const snails = fits.filter(({ mail }) => mail.snail).length;
    if (snails > 0) this.tally.count(slot, 'schnecke', snails);
    const points = fits.length + snails * (R.snail - 1);
    this.board.add(slot, points);
    events.push({ type: 'post', slot, x: box.x, z: box.z, points });
    if (this.board.get(slot) < R.goal || this.winner !== null) return;
    this.winner = slot;
    events.push({ type: 'won', slot, x: box.x, z: box.z, points });
  }

  private slip(carrier: Carrier, events: PostEvent[]): void {
    const now = this.clock.time;
    const gone = carrier.stack.find(({ mail, since }) => mail.snail && now - since > R.slipS);
    if (!gone) return;
    carrier.stack = carrier.stack.filter((item) => item !== gone);
    const { heading, slot } = carrier;
    // Sie rutscht nach hinten herunter und hat kurz Vorsprung.
    const back = { x: carrier.x - Math.sin(heading) * 0.9, z: carrier.z - Math.cos(heading) * 0.9 };
    const at = clampToBounds(back.x, back.z, YARD);
    Object.assign(gone.mail, at, { heading: heading + Math.PI, restUntil: now + 0.8 });
    this.mail.push(gone.mail);
    this.tally.count(slot, 'weg');
    events.push({ type: 'slip', slot, ...at, points: 0 });
  }

  private arrive(): void {
    const { rng } = this;
    this.nextAt = this.clock.time + R.spareS;
    for (let attempt = 0; attempt < 20; attempt++) {
      const at = randomInBounds(() => rng.next(), { kind: 'circle', radius: R.radius - 1.2 });
      const free =
        BOXES.every((box) => distance(box, at) > 2) &&
        this.carriers.every((carrier) => distance(carrier, at) > 1.5) &&
        this.mail.every((mail) => distance(mail, at) > 1.3);
      if (!free) continue;
      this.mail.push({
        ...{ id: this.serial++, stamp: Math.floor(rng.next() * 4), ...at },
        ...{ snail: rng.next() < R.snailShare, heading: rng.next() * 6.28, restUntil: 0 },
      });
      return;
    }
  }
}
