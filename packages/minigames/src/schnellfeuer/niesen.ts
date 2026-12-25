/**
 * MG-191 Nicht niesen! (CHAOS-113): Etwas nach dem anderen kitzelt unter der Nase. A nur beim
 * Taschentuch; wer sonst drückt, niest allen ins Gesicht. Kernfrage ist „was ist das?“, nicht
 * „wann?“ (das ist der Wecker). Rein.
 */
import { reactionSample, type BotAction, type BotProfile } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';
import { BaseMicro, PRESS_A } from './base.ts';
import { perSlot, type MicroDefinition, type MicroGame, type MicroInfo } from './micro.ts';

export const NIESEN_INFO: MicroInfo = {
  id: 'niesen',
  sketch: 'MG-191',
  title: 'Nicht niesen!',
  word: 'SCHNÄUZEN!',
  icon: '🤧',
  durationMs: 7_000,
  controls: { joystick: null, a: 'Schnäuzen', b: null },
};

export const NIESEN_RULES = {
  /** So viele Dinge kommen nacheinander, so viele davon sind Taschentücher. */
  things: 8,
  tissues: 3,
  firstAt: 0.35,
  everyS: 0.8,
  /** So lange ist ein Ding unter der Nase; danach ist kurz nichts da. */
  shownS: 0.72,
  /** So lange zählt ein Druck noch für ein Ding, das gerade verschwunden ist. */
  graceS: 0.08,
  /** Wer niest, kann so lange nicht drücken … */
  sneezeS: 0.7,
  /** … und die anderen wischen sich so lange das Gesicht ab (danach eine Weile geschützt). */
  wetS: 0.3,
  dryS: 2,
  /** Zuschlag für schnelles Zugreifen: Richtig erkennen zählt mehr als Tempo. */
  quick: 60,
  /** So schnell ist schnell genug; darunter entschiede nur noch die Leitung. */
  quickS: 0.55,
  penalty: 40,
} as const;

export const TICKLES = ['feder', 'pfeffer', 'blume'] as const;
export type NoseThing = 'taschentuch' | (typeof TICKLES)[number];

export interface Nose {
  points: number;
  hits: number;
  /** Letztes Taschentuch, das schon benutzt ist (Nummer des Dings). */
  usedThing: number;
  sneezeUntil: number;
  wetUntil: number;
  dryUntil: number;
}

export class NiesenGame extends BaseMicro {
  readonly things: readonly NoseThing[];
  readonly noses: Map<Slot, Nose>;

  constructor(slots: readonly Slot[], rng: MinigameRng) {
    super(NIESEN_INFO, slots);
    this.things = drawThings(rng);
    this.noses = perSlot(slots, () => ({
      points: 0,
      hits: 0,
      usedThing: -1,
      sneezeUntil: 0,
      wetUntil: 0,
      dryUntil: 0,
    }));
  }

  /** Beginn des Dings `index`. */
  startOf(index: number): number {
    return NIESEN_RULES.firstAt + index * NIESEN_RULES.everyS;
  }

  /** Nummer des Dings unter der Nase, −1 = gerade nichts. */
  shown(graceS = 0): number {
    const index = Math.floor((this.time - NIESEN_RULES.firstAt) / NIESEN_RULES.everyS);
    if (index < 0 || index >= this.things.length) return -1;
    return this.time - this.startOf(index) <= NIESEN_RULES.shownS + graceS ? index : -1;
  }

  press(slot: Slot, button: 'a' | 'b'): void {
    const nose = this.noses.get(slot);
    if (button !== 'a' || !nose || this.finished) return;
    if (this.time < nose.sneezeUntil || this.time < nose.wetUntil) return;
    const index = this.shown(NIESEN_RULES.graceS);
    if (index >= 0 && this.things[index] === 'taschentuch') {
      if (nose.usedThing === index) return;
      nose.usedThing = index;
      nose.hits++;
      const late = Math.max(0, this.time - this.startOf(index) - NIESEN_RULES.quickS);
      const early = 1 - late / NIESEN_RULES.everyS;
      nose.points += 100 + Math.round(Math.max(0, early) * NIESEN_RULES.quick);
      return;
    }
    nose.points = Math.max(0, nose.points - NIESEN_RULES.penalty);
    nose.sneezeUntil = this.time + NIESEN_RULES.sneezeS;
    for (const [other, victim] of this.noses) {
      if (other === slot || this.time < victim.dryUntil) continue;
      victim.wetUntil = this.time + NIESEN_RULES.wetS;
      victim.dryUntil = this.time + NIESEN_RULES.dryS;
    }
  }

  sneezing(slot: Slot): boolean {
    return this.time < (this.noses.get(slot)?.sneezeUntil ?? 0);
  }

  wet(slot: Slot): boolean {
    return this.time < (this.noses.get(slot)?.wetUntil ?? 0);
  }

  done(): boolean {
    return false;
  }

  scores() {
    return this.slots.map((slot) => ({ slot, score: this.noses.get(slot)?.points ?? 0 }));
  }

  status(slot: Slot): string | undefined {
    if (this.sneezing(slot)) return 'Hatschi!';
    if (this.wet(slot)) return 'Iiih, nass!';
    const hits = this.noses.get(slot)?.hits ?? 0;
    return hits > 0 ? `${String(hits)}× geputzt` : undefined;
  }
}

/** Taschentücher nie als Erstes und nie zweimal hintereinander, dazwischen Kitzeliges. */
function drawThings(rng: MinigameRng): NoseThing[] {
  const { things, tissues } = NIESEN_RULES;
  const spots: number[] = [];
  while (spots.length < tissues) {
    // Platz für den Rest lassen: jedes weitere braucht zwei Plätze.
    const from = (spots.at(-1) ?? -1) + 2;
    const to = things - 1 - (tissues - spots.length - 1) * 2;
    spots.push(rng.int(from, to));
  }
  return Array.from({ length: things }, (_, index) =>
    spots.includes(index) ? 'taschentuch' : (TICKLES[rng.int(0, TICKLES.length - 1)] ?? 'feder'),
  );
}

class NiesenBot {
  private thing = -1;
  private pressAt: number | null = null;

  constructor(
    private readonly slot: Slot,
    private readonly profile: BotProfile,
    private readonly rng: MinigameRng,
  ) {}

  act(game: MicroGame): BotAction | null {
    const niesen = game as NiesenGame;
    const index = niesen.shown();
    if (index >= 0 && index !== this.thing) {
      this.thing = index;
      const real = niesen.things[index] === 'taschentuch';
      const { falseStart, lapse, reactionMs } = this.profile;
      const press = this.rng.next() < (real ? 1 - lapse : falseStart * 0.3);
      this.pressAt = press ? niesen.time + reactionSample(this.rng, reactionMs) / 1000 : null;
    }
    if (this.pressAt === null || niesen.time < this.pressAt) return null;
    if (niesen.sneezing(this.slot) || niesen.wet(this.slot)) return null;
    this.pressAt = null;
    // Kommt die Hand zu spät, ist das Ding weg: Wer das merkt, drückt nicht mehr.
    return index >= 0 || this.rng.next() < this.profile.falseStart ? PRESS_A : null;
  }
}

export const NIESEN: MicroDefinition<NiesenGame> = {
  info: NIESEN_INFO,
  create: (slots, rng) => new NiesenGame(slots, rng),
  bot: (slot, profile, rng) => new NiesenBot(slot, profile, rng),
};
