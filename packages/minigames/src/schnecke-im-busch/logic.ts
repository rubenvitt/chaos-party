/**
 * Logik von Schnecke im Busch (rein, MG-221): Eine Schnecke kriecht Reihe für Reihe durch neun
 * Büsche. Drinnen ändert sie zweimal ihr Tempo, in den beiden Lücken glitzert kurz ihre Spur. Wer
 * möglichst knapp vor ihrem Auftauchen drückt, bekommt am meisten; danach gibt es nichts mehr.
 */
import { LAG_RULES, MatchRules, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const SCHNECKE_RULES = {
  rows: [4, 0, -4],
  columns: [-6, 0, 6],
  /** Halbe Breite eines Buschs (m) und wo seine Lücken sind (Anteil des Wegs). */
  bushHalf: 1.9,
  gaps: [0.36, 0.68],
  /** Kriechtempo draußen (m/s). */
  speed: 1.75,
  /** Tempo drinnen als Vielfaches, erstes Stück und Änderung je Lücke. */
  inside: [0.7, 1.7],
  change: [0.62, 1.55],
  /** So lange glitzert die Spur in einer Lücke (s). */
  glintS: 0.4,
  /** Kurve am Ende einer Reihe (s). */
  turnS: 1.1,
  leadS: 0.5,
  points: 10,
  /** So früh gibt es noch Punkte (s). */
  earlyS: 1.5,
  closest: 3,
  doubleFrom: 6,
  showS: 1.1,
} as const;
const R = SCHNECKE_RULES;

export interface Watcher {
  readonly slot: Slot;
  /** Wie lange vor dem Auftauchen gedrückt (s), negativ = zu spät, `null` = noch nicht. */
  lead: number | null;
  gain: number;
}

/** Ein Busch auf dem Weg, alle Zeiten auf der Spielzeit. */
export interface BushPlan {
  readonly x: number;
  readonly z: number;
  /** Laufrichtung in x. */
  readonly way: 1 | -1;
  readonly enterAt: number;
  readonly glints: readonly [number, number];
  readonly leaveAt: number;
}

export type SchneckeEvent =
  | { readonly type: 'enter' | 'glint' }
  | { readonly type: 'press'; readonly slot: Slot }
  | { readonly type: 'leave'; readonly best: Slot | null };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'knapp',
    min: 2,
    text: (name, n) => `${name} drückt ${n}× im letzten Moment.`,
  },
  { kind: 'top', stat: 'spaet', min: 3, text: (name) => `${name} ist langsamer als die Schnecke.` },
  { kind: 'top', stat: 'frueh', min: 3, text: (name) => `${name} hat einfach keine Geduld.` },
];

export class SchneckeLogic extends MatchRules<'knapp' | 'spaet' | 'frueh'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly watchers: Watcher[];
  readonly bushes: readonly BushPlan[];
  /** Laufender Busch und ob die Schnecke gerade drinsteckt. */
  at = 0;
  hidden = false;
  /** Bis wann das Ergebnis des letzten Buschs zu sehen ist. */
  shownUntil = 0;
  private glinted = 0;
  /** So viel Mal langsamer als geplant läuft der ganze Weg. */
  private stretch = 1;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.watchers = slots.map((slot) => ({ slot, lead: null, gain: 0 }));
    this.bushes = this.layPath(timeLimitMs / 1000);
  }

  get factor(): number {
    return this.at >= R.doubleFrom ? 2 : 1;
  }

  get bush(): BushPlan | undefined {
    return this.bushes[this.at];
  }

  watcher(slot: Slot): Watcher | undefined {
    return this.watchers.find((watcher) => watcher.slot === slot);
  }

  /** Wo die Schnecke gerade ist (auch im Busch, das verrät die Ansicht nicht). */
  snail(now = this.clock.time): { readonly x: number; readonly z: number; readonly way: 1 | -1 } {
    const speed = R.speed / this.stretch;
    const turnS = R.turnS * this.stretch;
    const n = this.bushes.findIndex(({ leaveAt }) => now < leaveAt);
    const next = this.bushes[n];
    const last = this.bushes[n < 0 ? this.bushes.length - 1 : n - 1];
    if (next && now >= next.enterAt) {
      const [first, second] = next.glints;
      const times = [next.enterAt, first, second, next.leaveAt];
      const shares = [0, ...R.gaps, 1];
      const part = times.findIndex((time) => now < time) - 1;
      const [from = 0, to = 1] = [times[part], times[part + 1]];
      const [low = 0, high = 1] = [shares[part], shares[part + 1]];
      const share = low + ((high - low) * (now - from)) / (to - from);
      return { x: next.x + (share * 2 - 1) * R.bushHalf * next.way, z: next.z, way: next.way };
    }
    if (!next) {
      const { leaveAt = 0, way = 1, x = 0, z = 0 } = last ?? {};
      return { x: x + (R.bushHalf + (now - leaveAt) * speed) * way, z, way };
    }
    if (!last || last.z === next.z) {
      return {
        x: next.x - (R.bushHalf + (next.enterAt - now) * speed) * next.way,
        z: next.z,
        way: next.way,
      };
    }
    // Am Ende der Reihe kriecht sie in einem Bogen in die nächste.
    const edge = last.x + (R.bushHalf + 1) * last.way;
    const out = last.leaveAt + 1 / speed;
    if (now < out)
      return {
        x: last.x + (R.bushHalf + (now - last.leaveAt) * speed) * last.way,
        z: last.z,
        way: last.way,
      };
    const turn = Math.min(1, (now - out) / turnS);
    if (turn < 1) {
      const bulge = Math.sin(turn * Math.PI) * 0.9 * last.way;
      return {
        x: edge + bulge,
        z: last.z + (next.z - last.z) * turn,
        way: turn < 0.5 ? last.way : next.way,
      };
    }
    return { x: edge + (now - out - turnS) * speed * next.way, z: next.z, way: next.way };
  }

  /** Glitzert gerade eine Lücke? Nummer der Lücke, sonst `null`. */
  get glint(): number | null {
    const { bush } = this;
    const now = this.clock.time;
    if (!bush) return null;
    const n = bush.glints.findIndex((at) => now >= at && now < at + R.glintS);
    return n < 0 ? null : n;
  }

  press(slot: Slot): SchneckeEvent | null {
    const watcher = this.watcher(slot);
    const { bush } = this;
    if (!watcher || !bush || !this.hidden || watcher.lead !== null) return null;
    // Übliche Leitung abziehen, sonst wäre „im letzten Moment“ am Handy immer zu spät.
    watcher.lead = bush.leaveAt - (this.clock.time - LAG_RULES.startS);
    return { type: 'press', slot };
  }

  step(dt: number): SchneckeEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const { bush } = this;
    if (!bush) return [];
    if (!this.hidden && now >= bush.enterAt) {
      this.hidden = true;
      this.glinted = 0;
      for (const watcher of this.watchers) Object.assign(watcher, { lead: null, gain: 0 });
      return [{ type: 'enter' }];
    }
    if (this.hidden && now >= bush.leaveAt) return [this.leave(now)];
    if (this.hidden && now >= (bush.glints[this.glinted] ?? Infinity)) {
      this.glinted++;
      return [{ type: 'glint' }];
    }
    return [];
  }

  private leave(now: number): SchneckeEvent {
    const leads = this.watchers.map(({ lead }) => lead ?? Infinity);
    const best = Math.min(...leads);
    for (const watcher of this.watchers) {
      const { lead, slot } = watcher;
      const near = lead === null ? 0 : Math.round(R.points * Math.max(0, 1 - lead / R.earlyS));
      watcher.gain = (near + (near > 0 && lead === best ? R.closest : 0)) * this.factor;
      this.board.add(slot, watcher.gain);
      if (lead === null) this.tally.count(slot, 'spaet');
      else if (lead < 0.25) this.tally.count(slot, 'knapp');
      else if (near === 0) this.tally.count(slot, 'frueh');
    }
    const winner = this.watchers.find(({ gain, lead }) => gain > 0 && lead === best);
    this.hidden = false;
    this.shownUntil = now + R.showS;
    this.at++;
    return { type: 'leave', best: winner?.slot ?? null };
  }

  /** Legt den ganzen Weg fest und streckt ihn so, dass er zur Spielzeit passt. */
  private layPath(endS: number): BushPlan[] {
    const { rng } = this;
    const between = ([low, high]: readonly [number, number]) => low + rng.next() * (high - low);
    const plans: BushPlan[] = [];
    let now = R.leadS;
    for (const [row, z] of R.rows.entries()) {
      const way = row % 2 === 0 ? 1 : -1;
      for (const [column, columnX] of R.columns.entries()) {
        const x = columnX * way;
        const gapX = 6 - R.bushHalf * 2;
        now += column > 0 ? gapX / R.speed : row > 0 ? 2 / R.speed + R.turnS : 0.8;
        const enterAt = now;
        const width = R.bushHalf * 2;
        let pace = R.speed * between(R.inside);
        const times = [...R.gaps, 1].map((share, n, all) => {
          if (n > 0) pace = Math.max(0.9, Math.min(3.2, pace * between(R.change)));
          now += (width * (share - (all[n - 1] ?? 0))) / pace;
          return now;
        });
        const [first = now, second = now] = times;
        plans.push({ x, z, way, enterAt, glints: [first, second], leaveAt: now });
      }
    }
    const factor = (endS - 1.4) / now;
    this.stretch = factor;
    return plans.map((plan) => ({
      ...plan,
      enterAt: plan.enterAt * factor,
      glints: [plan.glints[0] * factor, plan.glints[1] * factor],
      leaveAt: plan.leaveAt * factor,
    }));
  }
}
