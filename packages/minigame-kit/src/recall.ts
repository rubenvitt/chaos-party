/**
 * Zeigen, abfragen, auflösen (rein, CHAOS-103, ADR-021 Nachtrag 14): Rundenablauf für
 * Gedächtnisspiele und das Merkvermögen der Bots. Was gezeigt wird, wie man antwortet und was eine
 * Antwort zählt, schreibt jedes Spiel selbst.
 *
 * **Kein Wettrennen:** Alle antworten in demselben Fenster, die Lösung kommt erst danach. Wer
 * seine Antwort früher weiß, kann dafür mehr bekommen, aber niemand sieht sie vorher.
 */
import type { MinigameRng } from '@chaos-party/minigame-sdk';
import type { BotProfile } from './bots.ts';

export type RecallPhase = 'warten' | 'zeigen' | 'fragen' | 'loesen' | 'ende';

export interface RecallPlan {
  readonly rounds: number;
  /** Vorlauf vor der ersten Runde (s). */
  readonly leadS: number;
  /** Dauer je Runde (0 = erste); 0 s überspringt den Abschnitt fast unmerklich. */
  readonly showS: (round: number) => number;
  readonly askS: (round: number) => number;
  readonly solveS: number;
}

/** Spielt `rounds` Runden aus Zeigen, Fragen und Auflösen ab. */
export class RecallRounds {
  phase: RecallPhase = 'warten';
  /** Laufende Runde ab 0 (−1 = Vorlauf). */
  round = -1;
  private from = 0;
  private until: number;

  constructor(readonly plan: RecallPlan) {
    this.until = plan.leadS;
  }

  /** Einmal je Schritt: liefert den Abschnitt, der gerade begonnen hat, sonst `null`. */
  poll(now: number): RecallPhase | null {
    if (this.phase === 'ende' || now < this.until) return null;
    const { rounds, showS, askS, solveS } = this.plan;
    if (this.phase === 'zeigen') return this.enter('fragen', now, askS(this.round));
    if (this.phase === 'fragen') return this.enter('loesen', now, solveS);
    if (this.round + 1 >= rounds) return this.enter('ende', now, 0);
    this.round++;
    return this.enter('zeigen', now, showS(this.round));
  }

  /** Alle haben geantwortet: den laufenden Abschnitt nach `restS` beenden, nie später als geplant. */
  hurry(now: number, restS: number): void {
    this.until = Math.min(this.until, now + restS);
  }

  /** Anteil des laufenden Abschnitts, 0 am Anfang, 1 am Ende. */
  share(now: number): number {
    if (this.until <= this.from) return 1;
    return Math.min(1, Math.max(0, (now - this.from) / (this.until - this.from)));
  }

  /** So lange läuft der Abschnitt schon (s). */
  since(now: number): number {
    return now - this.from;
  }

  leftS(now: number): number {
    return Math.max(0, this.until - now);
  }

  get last(): boolean {
    return this.round === this.plan.rounds - 1;
  }

  private enter(phase: RecallPhase, now: number, seconds: number): RecallPhase {
    this.phase = phase;
    this.from = now;
    this.until = now + seconds;
    return phase;
  }
}

/** `count` Zeichen aus `options`, dasselbe höchstens `maxRun` Mal hintereinander. */
export function drawSequence<T>(
  options: readonly T[],
  count: number,
  rng: MinigameRng,
  maxRun = 1,
): T[] {
  const drawn: T[] = [];
  while (drawn.length < count) {
    const run = drawn.slice(-maxRun);
    const [first] = run;
    const tired = run.length === maxRun && run.every((item) => item === first);
    const fresh = tired ? options.filter((item) => item !== first) : options;
    drawn.push(rng.pick(fresh.length > 0 ? fresh : options));
  }
  return drawn;
}

/** `count` verschiedene Dinge aus `items` in zufälliger Reihenfolge. */
export function drawSome<T>(items: readonly T[], count: number, rng: MinigameRng): T[] {
  const rest = [...items];
  const drawn: T[] = [];
  while (drawn.length < count && rest.length > 0) {
    drawn.push(...rest.splice(Math.floor(rng.next() * rest.length), 1));
  }
  return drawn;
}

/**
 * Wie sicher ein Bot **eines** von `load` gleichzeitig gemerkten Dingen noch weiß (0–1). Annahme:
 * Profis behalten etwa sieben Dinge, Neulinge gut vier, dazu kommt ihr üblicher Aussetzer.
 */
export function recallChance(profile: BotProfile, load: number): number {
  const span = 2.5 + profile.judgement * 5;
  return (1 - profile.lapse) / (1 + Math.exp((load - span) / 1.2));
}
