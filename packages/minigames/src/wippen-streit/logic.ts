/**
 * Logik von Wippen-Streit (rein, MG-028): Alles spielt auf einer Linie. Die Wippe schwingt träge
 * zum Drehmoment aller, die darauf stehen; die Schräge zieht jeden abwärts. An den Enden ist das
 * Brett glatt. Aneinander vorbei kommt man, aber wo sich alle drängen, geht es abwärts.
 */
import {
  MatchRules,
  comeBack,
  createShover,
  fallOut,
  isMoving,
  isOut,
  isSafe,
  returners,
  setWalkerStick,
  shove,
  stepShover,
  type HighlightRule,
  type Shover,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const WIPPE_RULES = {
  half: 6.2,
  maxTilt: 0.32,
  /** Träge Schwingung zum Gleichgewicht: Rückstellung und Dämpfung. */
  stiffness: 3.2,
  damping: 2,
  /** So viel Moment (m Abstand je Person) braucht der volle Ausschlag. */
  fullLoad: 1.75,
  speed: 3.8,
  slide: 13,
  friction: 4,
  /** Ab hier ist das Brett glatt: Stöße tragen weiter. */
  slickFrom: 4.4,
  slickFriction: 1.7,
  push: { reach: 1.5, speed: 7, everyS: 0.85, recoil: 1.6 },
  payS: 0.5,
  /** Alle oben bekommen Punkte, wer am höchsten steht, mehr. */
  highPoints: 1,
  topPoints: 2,
  /** So hoch über der Mitte muss man mindestens stehen. */
  minHeight: 0.35,
  fallPoints: 3,
  pushPoints: 3,
  creditS: 1.8,
  outS: 1.7,
  graceS: 0.8,
  /** Ruck, wenn jemand abspringt oder von oben landet (rad/s je m Hebel). */
  jolt: 0.09,
  finaleS: 8,
} as const;

export interface Seesawer extends Shover {
  pushReadyAt: number;
  /** Bis dahin zeigt die Ansicht den Schubser. */
  pushUntil: number;
}

export type WippeEvent =
  | { readonly type: 'finale' }
  | { readonly type: 'swing' | 'pay' | 'fall' | 'back'; readonly who: Seesawer }
  | { readonly type: 'push'; readonly who: Seesawer; readonly hit: Seesawer };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'schubs',
    min: 2,
    text: (name, n) => `${name} schubst ${n} in den Pudding.`,
  },
  { kind: 'top', stat: 'gipfel', min: 12, text: (name) => `${name} hat die beste Aussicht.` },
  { kind: 'top', stat: 'platsch', min: 2, text: (name, n) => `${name} badet ${n}× im Pudding.` },
];

export class WippeLogic extends MatchRules<'schubs' | 'gipfel' | 'platsch'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly crew: Seesawer[];
  /** Neigung (rad): positiv = rechtes Ende (+x) unten. */
  tilt = 0;
  private turn = 0;
  private payAt: number = WIPPE_RULES.payS;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, WIPPE_RULES.finaleS);
    this.crew = slots.map((slot, index) => {
      const x = ((index + 0.5) / slots.length - 0.5) * 6;
      return { ...createShover(slot, x, 0, x > 0 ? -Math.PI / 2 : Math.PI / 2), ...IDLE };
    });
    this.turn = (rng.next() - 0.5) * 0.4;
  }

  member(slot: Slot): Seesawer | undefined {
    return this.crew.find((who) => who.slot === slot);
  }

  /** Höhe des Bretts bei `x` über der Mitte. */
  heightAt(x: number): number {
    return -Math.sin(this.tilt) * x;
  }

  /** Wer gerade am höchsten steht (und hoch genug). */
  get top(): Seesawer | null {
    const up = this.crew.filter((who) => !isOut(who));
    const best = up.sort((a, b) => this.heightAt(b.x) - this.heightAt(a.x))[0];
    return best && this.heightAt(best.x) >= WIPPE_RULES.minHeight ? best : null;
  }

  setStick(slot: Slot, x: number): void {
    const who = this.member(slot);
    if (who) setWalkerStick(who, x, 0);
  }

  /** Blickrichtung entlang des Bretts. */
  facing(who: Seesawer): 1 | -1 {
    return Math.sin(who.heading) >= 0 ? 1 : -1;
  }

  push(slot: Slot): WippeEvent | null {
    const who = this.member(slot);
    const now = this.clock.time;
    if (!who || isOut(who) || now < who.pushReadyAt) return null;
    const { reach, speed, everyS, recoil } = WIPPE_RULES.push;
    const dir = this.facing(who);
    who.pushReadyAt = now + everyS;
    who.pushUntil = now + 0.22;
    const ahead = (other: Seesawer) => (other.x - who.x) * dir;
    const hit = this.crew
      .filter((other) => other !== who && !isOut(other) && !isSafe(other, now))
      .filter((other) => ahead(other) > 0 && ahead(other) <= reach)
      .sort((a, b) => ahead(a) - ahead(b))[0];
    if (!hit) return { type: 'swing', who };
    shove(hit, dir, 0, speed, slot, now);
    who.vx -= dir * recoil;
    return { type: 'push', who, hit };
  }

  step(dt: number): WippeEvent[] {
    if (this.finished) return [];
    const events: WippeEvent[] = [];
    if (this.clock.tick(dt).finaleStarted) events.push({ type: 'finale' });
    const now = this.clock.time;
    this.swing(dt);
    const crew = this.crew.filter((who) => !isOut(who));
    for (const who of crew) {
      const slick = Math.abs(who.x) > WIPPE_RULES.slickFrom;
      who.vx += Math.sin(this.tilt) * WIPPE_RULES.slide * dt;
      const friction = slick ? WIPPE_RULES.slickFriction : WIPPE_RULES.friction;
      stepShover(who, dt, now, { speed: WIPPE_RULES.speed, friction });
      if (isMoving(who)) who.heading = who.stickX > 0 ? Math.PI / 2 : -Math.PI / 2;
    }
    for (const who of crew)
      if (Math.abs(who.x) > WIPPE_RULES.half + 0.1) this.drop(who, now, events);
    for (const who of returners(this.crew, now)) {
      const x = (this.tilt > 0 ? -1 : 1) * (0.5 + this.rng.next() * 1.5);
      comeBack(who, { x, z: 0 }, now, WIPPE_RULES.graceS);
      this.turn += x * WIPPE_RULES.jolt * 2;
      events.push({ type: 'back', who });
    }
    if (now >= this.payAt) {
      this.payAt += WIPPE_RULES.payS;
      const { top } = this;
      for (const who of this.crew) {
        if (isOut(who) || this.heightAt(who.x) < WIPPE_RULES.minHeight) continue;
        this.board.add(who.slot, who === top ? WIPPE_RULES.topPoints : WIPPE_RULES.highPoints);
        if (who === top) this.tally.count(who.slot, 'gipfel');
        events.push({ type: 'pay', who });
      }
    }
    return events;
  }

  private swing(dt: number): void {
    const { stiffness, damping, fullLoad, maxTilt } = WIPPE_RULES;
    const load = this.crew.reduce((sum, who) => sum + (isOut(who) ? 0 : who.x), 0);
    const goal = Math.max(-1, Math.min(1, load / (fullLoad * this.crew.length))) * maxTilt;
    this.turn += ((goal - this.tilt) * stiffness - this.turn * damping) * dt;
    this.tilt += this.turn * dt;
    if (Math.abs(this.tilt) <= maxTilt) return;
    this.tilt = Math.sign(this.tilt) * maxTilt;
    this.turn *= -0.25;
  }

  private drop(who: Seesawer, now: number, events: WippeEvent[]): void {
    const by = fallOut(who, now, WIPPE_RULES.outS, WIPPE_RULES.creditS);
    this.turn -= who.x * WIPPE_RULES.jolt;
    this.board.add(who.slot, -WIPPE_RULES.fallPoints);
    this.tally.count(who.slot, 'platsch');
    if (by !== null) {
      this.board.add(by, WIPPE_RULES.pushPoints);
      this.tally.count(by, 'schubs');
    }
    events.push({ type: 'fall', who });
  }
}

const IDLE = { pushReadyAt: 0, pushUntil: 0 };
