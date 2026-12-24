/**
 * Logik des Seiltanzes (rein, MG-073): vier Seile nebeneinander, vorn das Ziel. Wer läuft, wackelt;
 * der Stick gleicht seitlich aus. Ein Rütteln schickt eine Welle über alle Seile. Wer dann steht,
 * steckt sie weg, wer läuft, bekommt sie voll ab.
 */
import {
  clampStick,
  Cooldown,
  MatchRules,
  stepLean,
  type HighlightRule,
  type LeanState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const SEILTANZ_RULES = {
  course: 48,
  speed: 1.75,
  lean: { pull: 2.7, damping: 1.4 },
  /** Gegenhalten bei vollem Stick und Wackeln durchs Laufen. */
  control: 4.6,
  walkWobble: 2.1,
  wobbleS: [0.5, 1.1],
  /** Rütteln: Pause, Laufzeit der Welle, Stoß für Laufende, Stehende und einen selbst. */
  shakeRestS: 9,
  waveS: 0.8,
  shake: 2.8,
  braced: 0.3,
  own: 0.35,
  /** So langsam gilt als „steht“. */
  still: 0.2,
  hangS: 2.9,
  graceS: 1,
} as const;

export interface Dancer extends LeanState {
  readonly slot: Slot;
  distance: number;
  /** Tatsächliches Tempo, folgt dem Stick weich. */
  pace: number;
  stickX: number;
  stickY: number;
  /** Zufälliges Wackeln: Stärke jetzt und Wechsel um. */
  wobble: number;
  wobbleAt: number;
  hangUntil: number;
  safeUntil: number;
  readonly shaker: Cooldown;
}

export interface Wave {
  readonly by: Slot;
  readonly side: 1 | -1;
  readonly from: number;
  readonly hitsAt: number;
}

export type SeilEvent =
  | { readonly type: 'shake'; readonly slot: Slot }
  | { readonly type: 'hit' | 'braced' | 'fall' | 'climb' | 'finish'; readonly slot: Slot };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'opfer', min: 1, text: (n, c) => `${n} rüttelt ${c}× jemanden vom Seil.` },
  { kind: 'top', stat: 'hocke', min: 2, text: (n, c) => `${n} hockt ${c} Wellen einfach aus.` },
  { kind: 'top', stat: 'sturz', min: 3, text: (n, c) => `${n} baumelt ${c}× am Seil.` },
];

export class SeilLogic extends MatchRules<'opfer' | 'hocke' | 'sturz'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly dancers: Dancer[];
  waves: Wave[] = [];
  private lastHit = new Map<Slot, { by: Slot; at: number }>();

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.dancers = slots.map((slot) => ({
      slot,
      lean: 0,
      rate: 0,
      distance: 0,
      pace: 0,
      stickX: 0,
      stickY: 0,
      wobble: 0,
      wobbleAt: 0,
      hangUntil: 0,
      safeUntil: SEILTANZ_RULES.graceS,
      shaker: new Cooldown(SEILTANZ_RULES.shakeRestS),
    }));
  }

  override get finished(): boolean {
    return super.finished || this.dancers.some((who) => who.distance >= SEILTANZ_RULES.course);
  }

  dancer(slot: Slot): Dancer | undefined {
    return this.dancers.find((who) => who.slot === slot);
  }

  hangs(who: Dancer): boolean {
    return this.clock.time < who.hangUntil;
  }

  setStick(slot: Slot, x: number, y: number): null {
    const who = this.dancer(slot);
    if (who) ({ x: who.stickX, y: who.stickY } = clampStick(x, y));
    return null;
  }

  shake(slot: Slot): SeilEvent | null {
    const who = this.dancer(slot);
    const now = this.clock.time;
    if (!who || this.finished || this.hangs(who) || now < SEILTANZ_RULES.graceS) return null;
    if (!who.shaker.trigger(now)) return null;
    const side = this.rng.next() < 0.5 ? -1 : 1;
    this.waves.push({ by: slot, side, from: now, hitsAt: now + SEILTANZ_RULES.waveS });
    return { type: 'shake', slot };
  }

  step(dt: number): SeilEvent[] {
    if (this.finished) return [];
    const events: SeilEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    for (const wave of this.waves.filter(({ hitsAt }) => now >= hitsAt)) this.hit(wave, events);
    this.waves = this.waves.filter(({ hitsAt }) => now < hitsAt);
    for (const who of this.dancers) this.move(who, dt, events);
    return events;
  }

  private hit({ by, side }: Wave, events: SeilEvent[]): void {
    const R = SEILTANZ_RULES;
    const now = this.clock.time;
    for (const who of this.dancers) {
      if (this.hangs(who)) continue;
      const braced = who.pace < R.still;
      const force = who.slot === by ? R.own : braced ? R.braced : R.shake;
      who.rate += side * force * (now < who.safeUntil ? 0.3 : 1);
      if (who.slot === by) continue;
      this.lastHit.set(who.slot, { by, at: now });
      if (braced) this.tally.count(who.slot, 'hocke');
      events.push({ type: braced ? 'braced' : 'hit', slot: who.slot });
    }
  }

  private move(who: Dancer, dt: number, events: SeilEvent[]): void {
    const R = SEILTANZ_RULES;
    const now = this.clock.time;
    if (who.hangUntil > 0) {
      if (now < who.hangUntil) return;
      Object.assign(who, { hangUntil: 0, lean: 0, rate: 0, safeUntil: now + R.graceS });
      events.push({ type: 'climb', slot: who.slot });
    }
    const goal = Math.max(0, who.stickY) * R.speed;
    who.pace += (goal - who.pace) * Math.min(1, dt * 7);
    who.distance = Math.min(R.course, who.distance + who.pace * dt);
    if (now >= who.wobbleAt) {
      who.wobble = (this.rng.next() * 2 - 1) * R.walkWobble;
      who.wobbleAt = now + R.wobbleS[0] + this.rng.next() * (R.wobbleS[1] - R.wobbleS[0]);
    }
    const walking = who.pace / R.speed;
    const push = who.stickX * R.control + who.wobble * (0.25 + 0.75 * walking * walking);
    if (stepLean(who, push, dt, R.lean)) this.drop(who, events);
    if (who.distance >= R.course) events.push({ type: 'finish', slot: who.slot });
    this.board.set(who.slot, Math.floor(who.distance));
  }

  private drop(who: Dancer, events: SeilEvent[]): void {
    const now = this.clock.time;
    who.hangUntil = now + SEILTANZ_RULES.hangS;
    who.pace = 0;
    this.tally.count(who.slot, 'sturz');
    const cause = this.lastHit.get(who.slot);
    if (cause && now - cause.at < 2) this.tally.count(cause.by, 'opfer');
    events.push({ type: 'fall', slot: who.slot });
  }
}
