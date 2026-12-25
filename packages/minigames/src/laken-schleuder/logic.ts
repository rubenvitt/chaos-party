/**
 * Logik der Laken-Schleuder (rein, MG-225): Zwei halten ein Bettlaken. Wer A hält, zieht es zu sich;
 * so rückt es unter die Wasserbombe. Ziehen beim Fangen beide, ist es straff und die Bombe platzt.
 * Beim „Hopp“ schleudern sie: Wer zuerst zieht, lenkt die Bombe zu seiner Seite. Allein hängt das
 * Laken an einem Pfosten, der es immer zurückzieht, und früh oder spät drücken lenkt.
 */
import {
  LagTrim,
  otherSide,
  PairRules,
  type Crews,
  type HighlightRule,
  type Side,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const SHEET_RULES = {
  /** Laken: Tempo entlang der Hecke, Reichweite (halbe Breite), Rand. */
  speed: [2.7, 2.8, 2.5],
  catchR: [1.05, 0.85, 1.15],
  /** Eine Person ist eingenickt: Das Laken hängt schief. */
  sleepyR: 0.65,
  half: 3.4,
  /** Flugzeit krumm bis gerade, am Ende kürzer. */
  flyS: [1.95, 1.3],
  finalPace: 0.7,
  /** Vom Fangen bis zum „Hopp“. */
  hoppS: 0.85,
  /** So lange nach dem ersten Zug zählt der zweite noch als gemeinsam. */
  waitS: 0.34,
  lateS: 0.45,
  /** So viel lenkt 1 s Unterschied. */
  skew: 15,
  maxSkew: 3.2,
  restS: 0.45,
  caught: [1, 1, 1],
  /** Treffer: je Sechstel der Zeit etwas mehr. */
  splash: [2, 3, 4, 5, 7, 9],
} as const;

export interface Sheet {
  readonly side: Side;
  /** Lage entlang der Hecke. */
  at: number;
  /** Beide ziehen: straff. */
  taut: boolean;
}

export type Bomb =
  | {
      readonly state: 'fly';
      readonly side: Side;
      readonly from: number;
      readonly to: number;
      readonly start: number;
      readonly until: number;
    }
  | { readonly state: 'held'; readonly side: Side; readonly hoppAt: number }
  | { readonly state: 'gone'; readonly side: Side; readonly at: number; readonly until: number };

export type SheetEvent =
  | { readonly type: 'catch' | 'splash' | 'taut'; readonly side: Side; readonly at: number }
  | { readonly type: 'fling'; readonly side: Side; readonly together: boolean }
  | { readonly type: 'hopp'; readonly side: Side };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'gemeinsam',
    min: 2,
    text: (name, n) => `${name} zieht ${n}× im Gleichklang.`,
  },
  { kind: 'top', stat: 'gefangen', min: 4, text: (name, n) => `${name} fängt ${n} Wasserbomben.` },
  { kind: 'top', stat: 'nass', min: 2, text: (name, n) => `${name} wird ${n}× klatschnass.` },
];

export class SheetLogic extends PairRules<'gemeinsam' | 'gefangen' | 'nass'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly sheets: readonly [Sheet, Sheet] = [
    { side: 0, at: 0, taut: false },
    { side: 1, at: 0, taut: false },
  ];
  bomb: Bomb;
  /** Wer A hält. */
  readonly pulling = new Set<Slot>();
  /** Züge beim aktuellen „Hopp“ (Abweichung in s). */
  private readonly pulls = new Map<Slot, number>();
  private firstPullAt = Infinity;
  private hoppShown = false;
  private readonly lag = new LagTrim();

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number, crews?: Crews) {
    super(slots, rng, timeLimitMs, crews);
    this.bomb = this.drop(rng.next() < 0.5 ? 0 : 1);
  }

  /** Neue Bombe von oben. */
  private drop(side: Side): Bomb {
    const to = (this.rng.next() * 2 - 1) * 2.4;
    const start = this.clock.time;
    return { state: 'fly', side, from: 0, to, start, until: start + SHEET_RULES.flyS[0] };
  }

  /** So viel zählt ein Treffer gerade. */
  get worth(): number {
    const { splash } = SHEET_RULES;
    return splash[Math.min(5, Math.floor(this.clock.progress * 6))] ?? splash[0];
  }

  /** Zu welchem Ende des Lakens jemand zieht. Allein ist gegenüber der Pfosten. */
  end(slot: Slot): 1 | -1 {
    return this.crews[this.sideOf(slot)][0] === slot ? 1 : -1;
  }

  press(slot: Slot): null {
    this.stir(slot, true);
    this.pulling.add(slot);
    const { bomb } = this;
    if (bomb.state !== 'held' || bomb.side !== this.sideOf(slot) || this.pulls.has(slot))
      return null;
    const now = this.clock.time;
    if (now < bomb.hoppAt - 0.4) return null;
    this.pulls.set(slot, this.lag.offset(slot, now, bomb.hoppAt));
    this.lag.learn(slot, now, bomb.hoppAt);
    this.firstPullAt = Math.min(this.firstPullAt, now);
    return null;
  }

  release(slot: Slot): null {
    this.stir(slot);
    this.pulling.delete(slot);
    return null;
  }

  step(dt: number): SheetEvent[] {
    if (this.finished) return [];
    const R = SHEET_RULES;
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: SheetEvent[] = [];
    for (const sheet of this.sheets) this.shift(sheet, dt);
    const { bomb } = this;
    if (bomb.state === 'gone') {
      if (now >= bomb.until) this.bomb = this.drop(bomb.side);
    } else if (bomb.state === 'fly') {
      if (now >= bomb.until) events.push(this.land(bomb.side, bomb.to));
    } else {
      if (!this.hoppShown && now >= bomb.hoppAt) {
        this.hoppShown = true;
        events.push({ type: 'hopp', side: bomb.side });
      }
      const hands = this.hands(bomb.side);
      const all = hands.every((slot) => this.pulls.has(slot));
      const waited = now >= Math.min(this.firstPullAt + R.waitS, bomb.hoppAt + R.lateS);
      if ((all || waited) && now >= bomb.hoppAt) events.push(this.fling(bomb.side));
    }
    return events;
  }

  private shift(sheet: Sheet, dt: number): void {
    const R = SHEET_RULES;
    const { bomb } = this;
    const hands = this.hands(sheet.side);
    const pulls = hands.filter((slot) => this.pulling.has(slot));
    sheet.taut = hands.length > 1 && pulls.length === hands.length;
    if (bomb.state === 'held' && bomb.side === sheet.side) return;
    let way = pulls.reduce((sum, slot) => sum + this.end(slot), 0);
    // Allein zieht der Pfosten das Laken zurück.
    const [only] = hands;
    if (hands.length === 1 && only !== undefined && pulls.length === 0) way = -this.end(only);
    const at = sheet.at + way * this.bySize(sheet.side, R.speed) * dt;
    sheet.at = Math.max(-R.half, Math.min(R.half, at));
  }

  private land(side: Side, at: number): SheetEvent {
    const R = SHEET_RULES;
    const sheet = this.sheets[side];
    const now = this.clock.time;
    const sleepy = this.hands(side).length < this.crews[side].length;
    const under = Math.abs(sheet.at - at) <= (sleepy ? R.sleepyR : this.bySize(side, R.catchR));
    if (under && !sheet.taut) {
      this.credit(side, this.bySize(side, R.caught));
      for (const slot of this.hands(side)) this.tally.count(slot, 'gefangen');
      this.pulls.clear();
      this.firstPullAt = Infinity;
      this.hoppShown = false;
      this.bomb = { state: 'held', side, hoppAt: now + R.hoppS };
      return { type: 'catch', side, at: sheet.at };
    }
    const other = otherSide(side);
    this.credit(other, this.worth);
    for (const slot of this.crews[side]) this.tally.count(slot, 'nass');
    this.bomb = { state: 'gone', side, at, until: now + R.restS };
    return { type: under ? 'taut' : 'splash', side, at };
  }

  private fling(side: Side): SheetEvent {
    const R = SHEET_RULES;
    const now = this.clock.time;
    const hands = this.hands(side);
    const offsets = hands.map((slot) => ({
      end: this.end(slot),
      off: this.pulls.get(slot) ?? R.lateS,
    }));
    // Zu zweit zählt der Unterschied, allein früh oder spät.
    const lean =
      offsets.length > 1
        ? offsets.reduce((sum, { end, off }) => sum - end * off, 0)
        : (offsets[0]?.off ?? 0) * -(offsets[0]?.end ?? 1);
    const skew = Math.max(-R.maxSkew, Math.min(R.maxSkew, lean * R.skew));
    const sway = (this.rng.next() - 0.5) * 0.5;
    const from = this.sheets[side].at;
    const straight = 1 - Math.min(1, Math.abs(skew) / 2);
    const together = hands.length > 1 && straight > 0.6;
    if (together) for (const slot of hands) this.tally.count(slot, 'gemeinsam');
    const pace = 1 - (1 - R.finalPace) * this.clock.progress;
    const flyS = (R.flyS[0] + (R.flyS[1] - R.flyS[0]) * straight) * pace;
    const to = Math.max(-R.half + 0.3, Math.min(R.half - 0.3, from + skew + sway));
    this.bomb = { state: 'fly', side: otherSide(side), from, to, start: now, until: now + flyS };
    return { type: 'fling', side, together };
  }
}
