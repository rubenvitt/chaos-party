/**
 * Logik von Vogel-Melodie (rein, MG-094): Jede Runde singt der Vogel eine Folge von Richtungen, von
 * Runde zu Runde länger. Alle singen gleichzeitig und verdeckt nach, dann wird Ton für Ton
 * verglichen. Jeder Ton bis zum ersten Patzer zählt; wer am schlechtesten sang, wird gerupft.
 */
import {
  drawSequence,
  drawSome,
  MatchRules,
  RecallRounds,
  type HighlightRule,
  type RecallPhase,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export type Tone = 'hoch' | 'rechts' | 'tief' | 'links';
export const TONES: readonly Tone[] = ['hoch', 'rechts', 'tief', 'links'];

export const VOGEL_RULES = {
  /** Töne je Runde, Rufe des Kuckucks und Punkte je Ton (Zugaben zählen mehr). */
  rounds: [
    { tones: 4, cuckoos: 0, worth: 1 },
    { tones: 5, cuckoos: 1, worth: 1 },
    { tones: 6, cuckoos: 1, worth: 1 },
    { tones: 6, cuckoos: 2, worth: 2 },
    { tones: 7, cuckoos: 2, worth: 3 },
  ],
  leadInS: 0.4,
  toneS: 0.42,
  /** Anteil eines Takts, in dem der Ton klingt. */
  sounding: 0.7,
  askS: 1.5,
  askToneS: 0.42,
  compareS: 0.26,
  catS: 1.5,
  feathers: 2,
  /** Stick: ab hier ein Ton, und erst unter `rest` ist der nächste möglich. */
  flick: 0.6,
  rest: 0.35,
} as const;
const R = VOGEL_RULES;

export interface Note {
  readonly tone: Tone;
  readonly cuckoo: boolean;
}

export interface Singer {
  readonly slot: Slot;
  /** Verdeckt nachgesungene Töne dieser Runde. */
  sung: Tone[];
  /** Richtige Töne bis zum ersten Patzer. */
  right: number;
  ready: boolean;
  plucked: boolean;
}

export type VogelEvent =
  | { readonly type: 'phase'; readonly phase: RecallPhase }
  | { readonly type: 'note'; readonly note: Note }
  | { readonly type: 'sing'; readonly singer: Singer }
  | { readonly type: 'compare'; readonly singer: Singer; readonly right: boolean }
  | { readonly type: 'cat'; readonly singer: Singer };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'ganz', min: 2, text: (name, n) => `${name} singt ${n} Lieder fehlerfrei.` },
  {
    kind: 'top',
    stat: 'katze',
    min: 2,
    text: (name, n) => `${name} wird ${n}× von der Katze gerupft.`,
  },
  { kind: 'top', stat: 'toene', min: 15, text: (name, n) => `${name} trifft ${n} Töne.` },
];

export class VogelLogic extends MatchRules<'ganz' | 'katze' | 'toene'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly singers: Singer[];
  readonly rounds = new RecallRounds({
    rounds: R.rounds.length,
    leadS: 0.4,
    showS: (round) => this.compose(round),
    askS: () => R.askS + this.melody.length * R.askToneS,
    solveS: 0,
  });
  /** Was zu hören ist, mit Kuckuck. */
  notes: Note[] = [];
  /** Was man nachsingen soll. */
  melody: Tone[] = [];
  private heard = 0;
  /** So viele Töne sind schon verglichen. */
  compared = 0;
  private catDone = true;
  private solveUntil = 0;
  private solveFrom = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.singers = slots.map((slot) => {
      return { slot, sung: [], right: 0, ready: true, plucked: false };
    });
  }

  override get finished(): boolean {
    return (this.rounds.phase === 'ende' && !this.solving) || super.finished;
  }

  /** Das Vergleichen dauert so lange wie die Melodie, deshalb läuft es neben den Runden. */
  get solving(): boolean {
    return this.clock.time < this.solveUntil;
  }

  get worth(): number {
    return R.rounds[this.rounds.round]?.worth ?? 1;
  }

  singer(slot: Slot): Singer | undefined {
    return this.singers.find((singer) => singer.slot === slot);
  }

  /** Ton, der gerade klingt. */
  get sounding(): Note | null {
    if (this.rounds.phase !== 'zeigen') return null;
    const beat = (this.rounds.since(this.clock.time) - R.leadInS) / R.toneS;
    const n = Math.floor(beat);
    return beat - n < R.sounding ? (this.notes[n] ?? null) : null;
  }

  setStick(slot: Slot, x: number, y: number): VogelEvent | null {
    const singer = this.singer(slot);
    if (!singer) return null;
    const size = Math.hypot(x, y);
    if (size < R.rest) singer.ready = true;
    if (size < R.flick || !singer.ready || this.finished) return null;
    singer.ready = false;
    if (this.rounds.phase !== 'fragen' || singer.sung.length >= this.melody.length) return null;
    const flat = Math.abs(x) > Math.abs(y);
    singer.sung.push(flat ? (x > 0 ? 'rechts' : 'links') : y > 0 ? 'hoch' : 'tief');
    if (this.singers.every(({ sung }) => sung.length === this.melody.length)) {
      this.rounds.hurry(this.clock.time, 0.3);
    }
    return { type: 'sing', singer };
  }

  step(dt: number): VogelEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const now = this.clock.time;
    if (now < this.solveUntil) return this.compare(now);
    const events: VogelEvent[] = [];
    const phase = this.rounds.poll(now);
    if (phase) events.push({ type: 'phase', phase });
    if (phase === 'loesen') {
      this.compared = 0;
      this.catDone = false;
      this.solveFrom = now;
      this.solveUntil = now + (this.melody.length + 1) * R.compareS + R.catS;
    }
    if (this.rounds.phase === 'zeigen') {
      const due = Math.floor((this.rounds.since(now) - R.leadInS) / R.toneS);
      const note = this.notes[this.heard];
      if (note && due >= this.heard) {
        this.heard++;
        events.push({ type: 'note', note });
      }
    }
    return events;
  }

  /** Neue Melodie; liefert, wie lange sie dauert. */
  private compose(round: number): number {
    const { tones, cuckoos } = R.rounds[round] ?? R.rounds[0];
    const { rng } = this;
    this.melody = drawSequence(TONES, tones, rng, 2);
    this.heard = 0;
    for (const singer of this.singers)
      Object.assign(singer, { sung: [], right: 0, plucked: false });
    // Der Kuckuck ruft nie zuerst und nie zuletzt.
    const spots = Array.from({ length: tones - 1 }, (_, n) => n + 1);
    const calls = new Set(drawSome(spots, cuckoos, rng));
    this.notes = this.melody.flatMap((tone, n) => {
      const note = { tone, cuckoo: false };
      return calls.has(n) ? [{ tone: rng.pick(TONES), cuckoo: true }, note] : [note];
    });
    return R.leadInS + this.notes.length * R.toneS + 0.15;
  }

  private compare(now: number): VogelEvent[] {
    const events: VogelEvent[] = [];
    const n = this.compared;
    if (n < this.melody.length && now - this.solveFrom >= (n + 1) * R.compareS) {
      this.compared++;
      for (const singer of this.singers) {
        // Wer schon gepatzt hat, ist still.
        if (singer.right < n) continue;
        const right = singer.sung[n] === this.melody[n];
        if (right) {
          singer.right++;
          this.board.add(singer.slot, this.worth);
          this.tally.count(singer.slot, 'toene');
          if (singer.right === this.melody.length) this.tally.count(singer.slot, 'ganz');
        }
        events.push({ type: 'compare', singer, right });
      }
    }
    if (this.compared === this.melody.length && !this.catDone && now >= this.solveUntil - R.catS) {
      this.catDone = true;
      const worst = Math.min(...this.singers.map(({ right }) => right));
      const best = Math.max(...this.singers.map(({ right }) => right));
      for (const singer of this.singers) {
        if (singer.right > worst || worst === best) continue;
        singer.plucked = true;
        this.board.add(singer.slot, -R.feathers);
        this.tally.count(singer.slot, 'katze');
        events.push({ type: 'cat', singer });
      }
    }
    return events;
  }
}
