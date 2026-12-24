/**
 * Takt und Trefferfenster (rein, CHAOS-97, ADR-021 Nachtrag 8): eine Takt-Uhr mit wechselndem
 * Tempo, die Bewertung eines Drucks gegen einen Zielzeitpunkt und der Ausgleich der
 * Eingabelatenz je Platz. Melodie, Wertung und Strafen schreibt jedes Spiel selbst.
 *
 * **Latenz (ADR-010):** Zwischen Bild am Fernseher und Druck in der Logik liegen Anzeige, Funk
 * und Browser. Der Host kennt diese Zeit nicht. `LagTrim` lernt sie aus den Treffern selbst: Wer
 * immer gleich viel zu spät kommt, hat eine langsame Leitung, kein schlechtes Taktgefühl.
 */
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';
import { KitBot, gaussian, type BotAction, type BotProfile } from './bots.ts';

export const LAG_RULES = {
  /** Annahme vor dem ersten Treffer (s), nicht gemessen. */
  startS: 0.05,
  /** Mehr wird nie ausgeglichen (s). */
  maxS: 0.16,
  /** So viele Annahmen zählen am Anfang mit, damit ein Ausreißer nichts verschiebt. */
  prior: 2,
  memory: 15,
  /** Nur Drücke so nah am Ziel (roh, s) sagen etwas über die Leitung. */
  learnS: 0.35,
} as const;

/** Lernt je Platz, wie viel zu spät Drücke ankommen (Median der letzten Treffer). */
export class LagTrim {
  /** `prior`: für Spiele mit nur wenigen Drücken je Runde kleiner wählen, sie lernen dann schneller. */
  constructor(private readonly prior: number = LAG_RULES.prior) {}

  private readonly samples = new Map<Slot, number[]>();
  private readonly trims = new Map<Slot, number>();

  /** Ausgleich dieses Platzes (s). */
  of(slot: Slot): number {
    return this.trims.get(slot) ?? LAG_RULES.startS;
  }

  /** Zeitpunkt, zu dem der Druck gemeint war. */
  meant(slot: Slot, now: number): number {
    return now - this.of(slot);
  }

  /** Abstand zum Ziel (s) nach Ausgleich: negativ = zu früh. */
  offset(slot: Slot, now: number, target: number): number {
    return this.meant(slot, now) - target;
  }

  /**
   * Druck merken (nach dem Bewerten aufrufen, `now` und `target` unbereinigt). Auch knappe
   * Fehlversuche melden: Zählten nur Treffer, lernte der Ausgleich eine langsame Leitung nie ganz.
   */
  learn(slot: Slot, now: number, target: number): void {
    const raw = now - target;
    if (Math.abs(raw) > LAG_RULES.learnS) return;
    const list =
      this.samples.get(slot) ?? Array.from({ length: this.prior }, () => LAG_RULES.startS);
    list.push(raw);
    if (list.length > LAG_RULES.memory) list.shift();
    this.samples.set(slot, list);
    const sorted = [...list].sort((a, b) => a - b);
    const middle = (sorted.length - 1) / 2;
    const median = ((sorted[Math.floor(middle)] ?? 0) + (sorted[Math.ceil(middle)] ?? 0)) / 2;
    this.trims.set(slot, Math.max(0, Math.min(LAG_RULES.maxS, median)));
  }
}

export type Grade = 'perfect' | 'good';

/** Halbe Breite der Trefferfenster (s). */
export interface HitWindows {
  readonly perfect: number;
  readonly good: number;
}

/** Standard-Fenster: genau in ±100 ms, gut in ±220 ms. */
export const HIT_WINDOWS: HitWindows = { perfect: 0.1, good: 0.22 };

export function gradeOf(offset: number, windows: HitWindows = HIT_WINDOWS): Grade | null {
  const miss = Math.abs(offset);
  if (miss <= windows.perfect) return 'perfect';
  return miss <= windows.good ? 'good' : null;
}

/** Ab wann ein Ziel endgültig verpasst ist: spätester Druck auf der langsamsten Leitung. */
export function missedAfter(target: number, windows: HitWindows = HIT_WINDOWS): number {
  return target + windows.good + LAG_RULES.maxS;
}

/** Takt-Uhr: meldet Schläge und kennt den nächsten. `interval` darf sich je Schlag ändern. */
export class BeatClock {
  /** Nummer des letzten Schlags (−1 = noch keiner). */
  count = -1;
  lastAt: number;
  nextAt: number;

  constructor(
    public interval: number,
    startAt: number,
  ) {
    this.nextAt = startAt;
    this.lastAt = startAt - interval;
  }

  /** `true` in dem Schritt, in dem ein Schlag fällt. */
  tick(now: number): boolean {
    if (now < this.nextAt) return false;
    this.count++;
    this.lastAt = this.nextAt;
    this.nextAt += this.interval;
    return true;
  }

  /** 0 auf dem letzten Schlag, 1 auf dem nächsten. */
  phase(now: number): number {
    return Math.max(0, Math.min(1, (now - this.lastAt) / (this.nextAt - this.lastAt)));
  }
}

/** Wann ein Bot drückt, der `target` treffen will: Zeitfehler des Profils plus übliche Leitung. */
export function pressTime(target: number, profile: BotProfile, rng: MinigameRng): number {
  return target + LAG_RULES.startS + (gaussian(rng) * profile.timingSdMs) / 1000;
}

/** Bot, der Drücke im Voraus plant (Takt-Spiele): `plan` merkt vor, `due` liefert Fälliges. */
export abstract class TimedBot<G> extends KitBot<G> {
  private planned: { readonly at: number; readonly action: BotAction }[] = [];

  protected plan(at: number, action: BotAction): void {
    this.planned.push({ at, action });
    this.planned.sort((a, b) => a.at - b.at);
  }

  protected get idle(): boolean {
    return this.planned.length === 0;
  }

  protected forgetPlans(): void {
    this.planned = [];
  }

  protected due(now: number): BotAction | null {
    const next = this.planned[0];
    if (!next || next.at > now) return null;
    this.planned.shift();
    this.decisions++;
    return next.action;
  }
}
