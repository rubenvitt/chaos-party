/**
 * Logik von Kühlschrank-Glück (rein, MG-104): Jede Nacht geht die Tür immer wieder auf. Vorher
 * entscheiden alle gleichzeitig und verdeckt, ob sie bleiben. Leckereien teilen sich die Bleibenden,
 * was nicht aufgeht, bleibt als Rest für den, der geht. Das zweite Grummeln beendet die Nacht.
 */
import { MatchRules, RiskBank, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const KUEHL_RULES = {
  /** Fenster zum Entscheiden; haben sich alle entschieden, geht es gleich weiter. */
  chooseS: 1.5,
  hurryS: 0.25,
  showS: 0.95,
  scareS: 1.5,
  bedS: 1,
  /** Was im Kühlschrank steckt: Leckereien (Happen) und Monstergeräusche. */
  treats: [5, 7, 9, 11, 13, 17, 22],
  growls: 3,
  /** Jede Nacht ist besser gefüllt. */
  nightFactor: 0.5,
  /** Wer fast gleichzeitig zum Bett aufbricht, teilt sich die Reste. */
  sameS: 0.15,
  dawnS: 8,
} as const;
const R = KUEHL_RULES;

export type Choice = 'bleiben' | 'gehen';
export type Phase = 'waehlen' | 'zeigen' | 'schreck' | 'nacht';

export interface Snacker {
  readonly slot: Slot;
  /** Steht noch vor dem Kühlschrank. */
  up: boolean;
  /** Verdeckte Wahl; ohne Druck bleibt man. */
  choice: Choice | null;
  chosenAt: number;
  /** Was zuletzt dazukam (Anzeige). */
  gain: number;
  scared: boolean;
}

export type KuehlEvent =
  | { readonly type: 'choose'; readonly snacker: Snacker }
  | { readonly type: 'bed'; readonly snacker: Snacker; readonly amount: number }
  | { readonly type: 'treat'; readonly look: number; readonly share: number }
  | { readonly type: 'growl' }
  | { readonly type: 'scare'; readonly victims: readonly Snacker[] }
  | { readonly type: 'night' }
  | { readonly type: 'dawn' };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'schreck',
    min: 2,
    text: (name, n) => `${name} erschrickt ${n}× vor einer Gurke.`,
  },
  { kind: 'top', stat: 'allein', min: 2, text: (name) => `${name} nascht am liebsten allein.` },
  { kind: 'top', stat: 'reste', min: 6, text: (name, n) => `${name} sichert ${n} Reste.` },
];

export class KuehlLogic extends MatchRules<'schreck' | 'allein' | 'reste'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly bank: RiskBank;
  readonly snackers: Snacker[];
  phase: Phase = 'waehlen';
  night = 0;
  /** Wie oft es diese Nacht schon gegrummelt hat. */
  growls = 0;
  /** Reste auf dem Teller vor dem Kühlschrank. */
  crumbs = 0;
  /** Was gerade im Licht steht: Nummer der Leckerei, sonst `null`. */
  shown: number | null = null;
  /** So oft ging die Tür diese Nacht schon auf. */
  opened = 0;
  private until: number = KUEHL_RULES.chooseS + 0.5;
  private deck: (number | 'grummeln')[] = [];

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, R.dawnS);
    this.bank = new RiskBank(slots, this.board);
    this.snackers = slots.map((slot) => {
      return { slot, up: true, choice: null, chosenAt: 0, gain: 0, scared: false };
    });
    this.fill();
  }

  snacker(slot: Slot): Snacker | undefined {
    return this.snackers.find((snacker) => snacker.slot === slot);
  }

  get awake(): Snacker[] {
    return this.snackers.filter(({ up }) => up);
  }

  /** Happen einer Leckerei in dieser Nacht. */
  worth(look: number): number {
    return Math.round((R.treats[look] ?? 0) * (1 + this.night * R.nightFactor));
  }

  /** Wie viele Karten noch im Kühlschrank stecken und wie viele davon grummeln (für Bots). */
  get rest(): { cards: number; growls: number } {
    return {
      cards: R.treats.length + R.growls - this.opened,
      growls: R.growls - this.growls,
    };
  }

  /** 1 beim Öffnen des Fensters, 0 am Ende. */
  get timeLeft(): number {
    if (this.phase !== 'waehlen') return 0;
    return Math.max(0, Math.min(1, (this.until - this.clock.time) / R.chooseS));
  }

  choose(slot: Slot, choice: Choice): KuehlEvent | null {
    const snacker = this.snacker(slot);
    if (!snacker?.up || this.finished || this.phase !== 'waehlen') return null;
    // Bis die Tür aufgeht, darf man es sich anders überlegen.
    if (snacker.choice === choice) return null;
    snacker.choice = choice;
    snacker.chosenAt = this.clock.time;
    if (this.awake.every((other) => other.choice !== null)) {
      this.until = Math.min(this.until, this.clock.time + R.hurryS);
    }
    return { type: 'choose', snacker };
  }

  step(dt: number): KuehlEvent[] {
    if (this.finished) return [];
    const dawn = this.clock.tick(dt).finaleStarted;
    const now = this.clock.time;
    const events: KuehlEvent[] = dawn ? [{ type: 'dawn' }] : [];
    if (this.clock.expired) {
      // Der Wecker klingelt: Wer jetzt noch dasteht, darf behalten, was er in der Hand hat.
      for (const { slot } of this.awake) this.bank.bank(slot);
      return events;
    }
    if (now < this.until) return events;
    switch (this.phase) {
      case 'waehlen': {
        this.open(now, events);
        break;
      }
      case 'zeigen': {
        this.ask(now);
        break;
      }
      case 'schreck': {
        this.sleep(now);
        break;
      }
      case 'nacht': {
        this.night++;
        this.fill();
        for (const snacker of this.snackers) {
          Object.assign(snacker, { up: true, scared: false, gain: 0 });
        }
        events.push({ type: 'night' });
        this.ask(now);
      }
    }
    return events;
  }

  private ask(now: number): void {
    this.phase = 'waehlen';
    this.until = now + R.chooseS;
    this.shown = null;
    for (const snacker of this.snackers) snacker.choice = null;
  }

  private sleep(now: number): void {
    this.phase = 'nacht';
    this.until = now + R.bedS;
    this.shown = null;
  }

  private open(now: number, events: KuehlEvent[]): void {
    this.leave(events);
    const stay = this.awake;
    if (stay.length === 0) {
      this.sleep(now);
      return;
    }
    this.phase = 'zeigen';
    this.until = now + R.showS;
    this.opened++;
    const card = this.deck.pop() ?? 'grummeln';
    if (card === 'grummeln') {
      this.growls++;
      for (const snacker of stay) snacker.gain = 0;
      if (this.growls < 2) {
        events.push({ type: 'growl' });
        return;
      }
      this.phase = 'schreck';
      this.until = now + R.scareS;
      for (const snacker of stay) {
        this.bank.bust(snacker.slot);
        Object.assign(snacker, { up: false, scared: true });
        this.tally.count(snacker.slot, 'schreck');
      }
      events.push({ type: 'scare', victims: stay });
      return;
    }
    this.shown = card;
    const worth = this.worth(card);
    const share = Math.floor(worth / stay.length);
    this.crumbs += worth - share * stay.length;
    for (const snacker of stay) {
      this.bank.add(snacker.slot, share);
      snacker.gain = share;
      if (stay.length === 1 && this.snackers.length > 1) this.tally.count(snacker.slot, 'allein');
    }
    events.push({ type: 'treat', look: card, share });
  }

  private leave(events: KuehlEvent[]): void {
    const leaving = this.awake.filter(({ choice }) => choice === 'gehen');
    // Die Reste nimmt mit, wer zuerst losgeschlichen ist.
    const first = Math.min(...leaving.map(({ chosenAt }) => chosenAt));
    const quick = leaving.filter(({ chosenAt }) => chosenAt <= first + R.sameS);
    const share = quick.length > 0 ? Math.floor(this.crumbs / quick.length) : 0;
    this.crumbs -= share * quick.length;
    for (const snacker of leaving) {
      const { slot } = snacker;
      snacker.up = false;
      const rest = quick.includes(snacker) ? share : 0;
      if (rest > 0) {
        this.bank.add(slot, rest);
        this.tally.count(slot, 'reste', rest);
      }
      events.push({ type: 'bed', snacker, amount: this.bank.bank(slot) });
    }
  }

  private fill(): void {
    const deck: (number | 'grummeln')[] = [
      ...R.treats.keys(),
      ...Array.from({ length: R.growls }, () => 'grummeln' as const),
    ];
    for (let n = deck.length - 1; n > 0; n--) {
      const other = Math.floor(this.rng.next() * (n + 1));
      [deck[n], deck[other]] = [deck[other] ?? 0, deck[n] ?? 0];
    }
    this.deck = deck;
    this.growls = 0;
    this.opened = 0;
    this.crumbs = 0;
  }
}
