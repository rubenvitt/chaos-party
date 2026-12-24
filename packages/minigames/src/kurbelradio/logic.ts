/**
 * Logik von Kurbelradio (rein, MG-052): Sender mit eigenem Tempo und eigener Drehrichtung, für alle
 * gleichzeitig. Musik spielt nur, solange die Drehzahl im Feld des Senders liegt; je länger ohne
 * Aussetzer, desto mehr zählt sie.
 */
import { Deck, MatchRules, StickCrank, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const RADIO_RULES = {
  /** Drehzahlen der Sender (Umdrehungen/s): Walzer, Marsch, Polka. */
  tempos: [0.7, 1.15, 1.7],
  /** Halbe Breite des grünen Felds: Anteil des Tempos plus fester Rand. */
  bandShare: 0.25,
  bandEdge: 0.09,
  /** Wie lange ein Sender läuft (s, von bis) und wie früh das Rauschen den Wechsel ankündigt. */
  stationS: [4.6, 6.6],
  noticeS: 0.9,
  /** Nach dem Wechsel zählt es erst nach dieser Umstellzeit wieder als Aussetzer (s). */
  settleS: 1.1,
  /** Takte je Sekunde im Feld, dazu Zuschlag bis `streakS` ohne Aussetzer. */
  perS: 3.5,
  streakS: 4,
  streakBonus: 0.6,
  /** Extra-Takte für das erste Radio am neuen Sender und für alle, die fast gleichzeitig da sind. */
  firstBonus: 4,
  tieS: 0.2,
  /** So viel Aussetzer verzeiht das Ohr (s). */
  graceS: 0.3,
  /** Drehzahl am Ende der Skala. */
  scaleMax: 2.4,
} as const;

export interface Station {
  readonly id: number;
  /** Tempo mit Richtung (positiv = im Uhrzeigersinn). */
  readonly target: number;
  readonly from: number;
  readonly until: number;
}

export interface Radio {
  readonly slot: Slot;
  readonly crank: StickCrank;
  playing: boolean;
  /** Seit wann ununterbrochen Musik läuft, und wann zuletzt. */
  since: number;
  heardAt: number;
  beats: number;
  /** Letzter Sender, den dieses Radio getroffen hat. */
  found: number;
}

export interface RadioEvent {
  readonly type: 'notice' | 'station' | 'first' | 'play' | 'static' | 'groove';
  readonly slot?: Slot;
}

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'erste', min: 2, text: (name, n) => `${name} findet ${n} Sender zuerst.` },
  { kind: 'top', stat: 'laenge', min: 8, text: (name, n) => `${name} hält ${n} s Musik am Stück.` },
  { kind: 'top', stat: 'falsch', min: 3, text: (name, n) => `${name} kurbelt ${n} s verkehrt.` },
];

export class RadioLogic extends MatchRules<'laenge' | 'falsch' | 'erste'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly radios: Radio[];
  station: Station;
  /** Der nächste Sender steht schon fest und kündigt sich im Rauschen an. */
  next: Station;
  private noticed = false;
  /** Wann das erste Radio den laufenden Sender getroffen hat. */
  private foundAt = Infinity;
  private readonly tempos: Deck<number>;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.tempos = new Deck(RADIO_RULES.tempos, rng);
    this.station = this.tune(null);
    this.next = this.tune(this.station);
    this.radios = slots.map((slot) => {
      const silent = { playing: false, since: 0, heardAt: -1, beats: 0, found: 0 };
      return { slot, crank: new StickCrank(), ...silent };
    });
  }

  radio(slot: Slot): Radio | undefined {
    return this.radios.find((radio) => radio.slot === slot);
  }

  turn(slot: Slot, x: number, y: number): null {
    if (!this.finished) this.radio(slot)?.crank.move(x, y);
    return null;
  }

  /** Halbe Breite des grünen Felds um `target`. */
  band(target: number): number {
    return Math.abs(target) * RADIO_RULES.bandShare + RADIO_RULES.bandEdge;
  }

  step(dt: number): RadioEvent[] {
    if (this.finished) return [];
    const R = RADIO_RULES;
    const events: RadioEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    if (!this.noticed && now >= this.station.until - R.noticeS) {
      this.noticed = true;
      events.push({ type: 'notice' });
    }
    if (now >= this.station.until) {
      this.station = this.next;
      this.next = this.tune(this.station);
      this.noticed = false;
      this.foundAt = Infinity;
      events.push({ type: 'station' });
    }
    for (const radio of this.radios) {
      radio.crank.step(dt);
      const type = this.listen(radio, now, dt);
      if (type) events.push({ type, slot: radio.slot });
    }
    return events;
  }

  private listen(radio: Radio, now: number, dt: number): RadioEvent['type'] | null {
    const R = RADIO_RULES;
    const { id, target, from } = this.station;
    const { speed } = radio.crank;
    if (Math.abs(speed - target) <= this.band(target)) {
      const fresh = !radio.playing;
      if (fresh) radio.since = now;
      const before = now - dt - radio.since;
      const length = now - radio.since;
      radio.playing = true;
      radio.heardAt = now;
      radio.beats += (R.perS + Math.min(length, R.streakS) * R.streakBonus) * dt;
      this.board.set(radio.slot, Math.floor(radio.beats));
      this.tally.peak(radio.slot, 'laenge', Math.round(length));
      // Der erste Sender läuft schon beim Start, um den gibt es kein Rennen.
      const early = now <= this.foundAt + R.tieS;
      if (radio.found !== id && length >= R.graceS && now >= from) {
        radio.found = id;
        if (!early) return null;
        this.foundAt = Math.min(this.foundAt, now);
        radio.beats += R.firstBonus;
        this.tally.count(radio.slot, 'erste');
        return 'first';
      }
      if (fresh) return 'play';
      return before < R.streakS && length >= R.streakS ? 'groove' : null;
    }
    if (speed * target < -0.1) this.tally.count(radio.slot, 'falsch', dt);
    if (!radio.playing) return null;
    // Beim Umstellen auf einen neuen Sender reißt die Musik nicht gleich ab.
    if (now < radio.heardAt + R.graceS || now < from + R.settleS) return null;
    radio.playing = false;
    return 'static';
  }

  /** Neuer Sender: anderes Tempo, meistens andersherum. */
  private tune(last: Station | null): Station {
    const { stationS } = RADIO_RULES;
    const flip = last !== null && this.rng.next() < 0.7;
    const way = last === null ? 1 : Math.sign(last.target) * (flip ? -1 : 1);
    let tempo = this.tempos.draw();
    // Gleiches Tempo in gleicher Richtung wäre kein Wechsel.
    if (last && !flip && tempo === Math.abs(last.target)) tempo = this.tempos.draw();
    const from = last?.until ?? 0;
    const until = from + stationS[0] + this.rng.next() * (stationS[1] - stationS[0]);
    return { id: (last?.id ?? -1) + 1, target: tempo * way, from, until };
  }

  protected override facts() {
    return { falsch: (slot: Slot) => Math.round(this.tally.get(slot, 'falsch')) };
  }
}
