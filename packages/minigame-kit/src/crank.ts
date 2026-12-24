/**
 * Kurbeln mit dem Stick (rein, CHAOS-99, ADR-021 Nachtrag 10): macht aus Stick-Stellungen
 * Umdrehungen und eine geglättete Drehzahl. Was das Kurbeln bewirkt, schreibt jedes Spiel selbst.
 *
 * **Warum nicht der Winkel des Sticks:** Der Ring springt dorthin, wo der Daumen aufsetzt
 * (`Joystick`). Wer am Rand seines Kreises ansetzt, kreist um einen Punkt neben der Mitte; der
 * Winkel zur Mitte liefe dann nur halb so schnell und spränge in der Totzone. Gezählt wird darum,
 * wie sich die **Bewegungsrichtung** dreht: Jeder geschlossene Kreis ergibt genau eine Umdrehung,
 * egal wo er liegt und wie klein er ist. Das trägt auch die kleinen Zonen am geteilten iPad.
 *
 * **Rütteln zählt nicht:** Hin und her dreht die Richtung um 180°; solche Kehren fallen weg.
 */
import { gaussian, type BotAction, type BotProfile } from './bots.ts';
import type { MinigameRng } from '@chaos-party/minigame-sdk';

const TURN = Math.PI * 2;

export const CRANK_RULES = {
  /** So weit (Anteil des Stick-Wegs) muss der Daumen wandern, bevor eine Richtung gilt. */
  minStep: 0.12,
  /** Schärfere Knicke (Radiant) sind Rütteln, kein Kreisen. */
  maxBend: 2.2,
  /** Glättung der Drehzahl (s). */
  smoothS: 0.18,
} as const;

/** Kürzester Winkel, −π … π. */
function wrap(angle: number): number {
  return angle - TURN * Math.round(angle / TURN);
}

export class StickCrank {
  /** Geglättete Drehzahl in Umdrehungen/s, positiv = im Uhrzeigersinn. */
  speed = 0;
  /** Summe aller Umdrehungen mit Vorzeichen (für die Stellung der Kurbel im Bild). */
  turns = 0;
  private x = 0;
  private y = 0;
  private heading: number | null = null;
  private fresh = 0;

  /** Neue Stick-Stellung (x nach rechts, y nach oben), beliebig oft je Schritt. */
  move(x: number, y: number): void {
    const [dx, dy] = [x - this.x, y - this.y];
    if (Math.hypot(dx, dy) < CRANK_RULES.minStep) return;
    this.x = x;
    this.y = y;
    const heading = Math.atan2(dx, dy);
    if (this.heading !== null) {
      const bend = wrap(heading - this.heading);
      if (Math.abs(bend) <= CRANK_RULES.maxBend) this.fresh += bend / TURN;
    }
    this.heading = heading;
  }

  /** Ein fester Schritt; liefert die Umdrehungen seit dem letzten Schritt (mit Vorzeichen). */
  step(dt: number): number {
    const done = this.fresh;
    this.fresh = 0;
    this.turns += done;
    const blend = Math.exp(-dt / CRANK_RULES.smoothS);
    this.speed = this.speed * blend + (done / dt) * (1 - blend);
    if (Math.abs(this.speed) < 0.01) this.speed = 0;
    return done;
  }
}

/** Daumen eines Bots, der kurbelt: hält die gewünschte Drehzahl, je nach Können unruhig. */
export class BotThumb {
  private angle = 0;
  private wobble = 0;

  constructor(
    private readonly profile: BotProfile,
    private readonly rng: MinigameRng,
  ) {}

  /** Stick für diesen Schritt; `speed` in Umdrehungen/s, 0 = Daumen ruht. */
  crank(speed: number, dt = 1 / 60): BotAction {
    this.wobble += (gaussian(this.rng) * this.profile.aimNoise - this.wobble) * Math.min(1, dt * 4);
    this.angle += speed * (1 + this.wobble) * TURN * dt;
    return { stick: { x: Math.sin(this.angle), y: Math.cos(this.angle) } };
  }
}
