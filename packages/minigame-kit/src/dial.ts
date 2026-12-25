/**
 * Auswahl-Rad (rein, CHAOS-108, ADR-021 Nachtrag 19): eine Zahl geheim am eigenen Controller
 * einstellen. Ein kurzer Ausschlag dreht um eins, gehalten läuft das Rad immer schneller, A legt
 * fest. Am Handy stehen die Zahl und ihre beiden Nachbarn, ein Tipp darauf legt sie ebenfalls
 * fest. Wonach gefragt wird und was eine gute Zahl zählt, schreibt jedes Spiel selbst.
 */
import type { MinigameSecret, Slot } from '@chaos-party/minigame-sdk';

export const DIAL_RULES = {
  /** Ab diesem Ausschlag dreht sich das Rad. */
  deadzone: 0.35,
  /** So lange hält man, bis es von selbst weiterläuft (s). */
  delayS: 0.3,
  /** Zahlen je Sekunde am Anfang, Zuwachs je Sekunde und Höchsttempo. */
  startRate: 5,
  gain: 14,
  maxRate: 22,
} as const;
const D = DIAL_RULES;

/** Was am Controller über und in den Feldern steht. */
export interface DialFace {
  /** Frage, höchstens 24 Zeichen. */
  readonly prompt: string;
  readonly icon: string;
  readonly label: (value: number) => string;
}

export class NumberDial {
  value: number;
  locked = false;
  private way = 0;
  private heldS = 0;
  private due = 0;

  constructor(
    readonly slot: Slot,
    readonly min: number,
    readonly max: number,
    start: number = min,
  ) {
    this.value = this.clamp(start);
  }

  /** Neue Frage: Rad steht auf `start` und ist wieder offen. Ein gehaltener Stick dreht weiter. */
  reset(start: number): void {
    this.value = this.clamp(start);
    this.locked = false;
    this.heldS = 0;
    this.due = 0;
  }

  /** Stick: rechts und oben mehr, links und unten weniger (die stärkere Achse zählt). */
  turn(x: number, y = 0): void {
    const push = Math.abs(x) >= Math.abs(y) ? x : y;
    const way = Math.abs(push) > D.deadzone ? Math.sign(push) : 0;
    if (way === this.way) return;
    this.way = way;
    this.heldS = 0;
    this.due = 0;
    this.move(way);
  }

  step(dt: number): void {
    if (this.way === 0) return;
    this.heldS += dt;
    if (this.heldS < D.delayS) return;
    this.due += dt * Math.min(D.maxRate, D.startRate + (this.heldS - D.delayS) * D.gain);
    const whole = Math.floor(this.due);
    this.due -= whole;
    this.move(this.way * whole);
  }

  /** Zahl festlegen; `false`, wenn sie schon feststeht. */
  lock(): boolean {
    if (this.locked) return false;
    this.locked = true;
    return true;
  }

  /** Angetippte Option (`secret().options`) festlegen; Fremdes wird übergangen. */
  choose(option: string): boolean {
    const hit = this.around().find((value) => optionId(value) === option);
    if (hit === undefined || !this.lock()) return false;
    this.value = hit;
    return true;
  }

  /** Private Ansicht für den Controller: die Zahl in der Mitte, daneben ihre Nachbarn. */
  secret(face: DialFace, open: boolean): MinigameSecret {
    const aim = optionId(this.value);
    return {
      prompt: face.prompt,
      options: this.around().map((value) => ({
        id: optionId(value),
        icon: face.icon,
        label: face.label(value),
      })),
      aim: open && !this.locked ? aim : null,
      pick: this.locked ? aim : null,
      locked: !open,
    };
  }

  private around(): number[] {
    return [-1, 0, 1].map((by) => this.value + by).filter((value) => value === this.clamp(value));
  }

  private move(by: number): void {
    if (!this.locked) this.value = this.clamp(this.value + by);
  }

  private clamp(value: number): number {
    return Math.max(this.min, Math.min(this.max, Math.round(value)));
  }
}

const optionId = (value: number) => `zahl-${String(value)}`;

/**
 * Stick eines Bots, der sein Rad auf `target` dreht: weit weg halten, kurz davor loslassen und
 * tippen. `beat` wechselt bei jedem Blick des Bots, damit aus Tippen einzelne Ausschläge werden.
 */
export function steerDial(dial: NumberDial, target: number, beat: boolean): number {
  const gap = target - dial.value;
  if (gap === 0) return 0;
  const way = Math.sign(gap);
  return Math.abs(gap) > 4 || beat ? way : 0;
}
