/**
 * Runden mit geheimer Wahl (rein, CHAOS-105, ADR-021 Nachtrag 16): Ablauf in Abschnitten, Wahl am
 * eigenen Controller, gemeinsames Aufdecken. Mehrere Wahl-Abschnitte je Runde sind möglich (erst
 * verstecken, dann tippen). Was zur Wahl steht und was sie bedeutet, schreibt jedes Spiel selbst.
 *
 * **Geheim bleibt geheim:** Bots und Bildschirm sehen nur `hasChosen`. Die Wahl selbst bekommt das
 * Spiel erst in `decide`, wenn der Abschnitt vorbei ist.
 */
import type {
  MinigameRng,
  MinigameSecret,
  MinigameSecretOption,
  Slot,
} from '@chaos-party/minigame-sdk';
import { KitBot, reactionSample, type BotAction } from './bots.ts';
import { TIME_EPSILON } from './clock.ts';
import { MatchRules } from './rules.ts';
import { SecretPicks } from './secret.ts';

export interface VotePhase<P extends string> {
  readonly name: P;
  readonly s: number;
  /** In diesem Abschnitt wird geheim gewählt. */
  readonly ask?: true;
}

export interface VoteScript<P extends string> {
  readonly rounds: number;
  readonly leadS: number;
  readonly phases: readonly VotePhase<P>[];
}

/** Spielzeit in ms, wenn niemand wählt (sonst geht es früher weiter). */
export function voteMs({ rounds, leadS, phases }: VoteScript<string>): number {
  return Math.round((leadS + rounds * phases.reduce((sum, { s }) => sum + s, 0)) * 1000);
}

export type VoteEvent<P extends string> =
  { readonly type: 'phase'; readonly phase: P } | { readonly type: 'chosen'; readonly slot: Slot };

/** Haben alle gewählt, wird nach dieser Zeit aufgedeckt (s). */
const HURRY_S = 0.35;
/** Stick zu Platz in der Auswahl: links, oben, rechts, unten. */
const STICKS = [
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 1, y: 0 },
  { x: 0, y: -1 },
] as const;

/** Platz in der Auswahl, auf den der Stick zeigt (0 links, 1 oben, 2 rechts, 3 unten). */
export function stickIndex(x: number, y: number): number | null {
  if (Math.hypot(x, y) < 0.5) return null;
  if (Math.abs(x) > Math.abs(y)) return x < 0 ? 0 : 2;
  return y > 0 ? 1 : 3;
}

export abstract class VoteRules<
  P extends string,
  O extends string,
  E,
  K extends string = string,
> extends MatchRules<K> {
  phase: P | 'warten' | 'ende' = 'warten';
  /** Laufende Runde ab 0 (−1 = Vorlauf). */
  round = -1;
  /** Gewählt wird mit A und B (die ersten zwei Möglichkeiten) statt mit Stick und A. */
  readonly buttons: boolean = false;
  /** Ohne A zählt am Ende, wohin der Stick zuletzt gezeigt hat. */
  protected readonly aimCounts: boolean = false;
  /** So viele Runden am Ende zählen doppelt. */
  protected readonly finaleRounds: number = 2;
  /** Was jeder Platz in dieser Runde bekommen (oder verloren) hat, für die Anzeige. */
  readonly gains = new Map<Slot, number>();
  /** Aufgedeckte Gewohnheiten je Platz als Zahlen von 0 bis 1 (was sie heißen, sagt das Spiel). */
  readonly habits = new Map<Slot, number[]>();
  readonly #picks: SecretPicks<O>;
  #shown = new Map<Slot, O | null>();
  private index = -1;
  private from = 0;
  private until: number;

  constructor(
    slots: readonly Slot[],
    rng: MinigameRng,
    timeLimitMs: number,
    readonly script: VoteScript<P>,
  ) {
    super(slots, rng, timeLimitMs);
    this.#picks = new SecretPicks(slots);
    this.until = script.leadS;
  }

  /** Was dieser Platz gerade wählen kann, höchstens vier Dinge (leer = nichts). */
  abstract menu(slot: Slot): readonly (MinigameSecretOption & { readonly id: O })[];
  /** Frage über der Auswahl am eigenen Controller (≤ 24 Zeichen). */
  protected abstract prompt(slot: Slot): string;
  /** Ein Abschnitt beginnt: Runde vorbereiten, werten. Die Ereignisse folgen auf `phase`. */
  protected abstract enter(phase: P): readonly E[];
  /** Eine Wahl ist geschlossen (`null` = nichts gewählt). */
  protected abstract decide(phase: P, picks: ReadonlyMap<Slot, O | null>): void;

  /** Darf dieser Platz in diesem Abschnitt mitwählen? */
  mayVote(slot: Slot): boolean {
    return this.slots.includes(slot);
  }

  override get finished(): boolean {
    return this.phase === 'ende' || super.finished;
  }

  get asking(): boolean {
    return this.phase !== 'ende' && this.script.phases[this.index]?.ask === true;
  }

  get last(): boolean {
    return this.round === this.script.rounds - 1;
  }

  /** Endspurt: Die letzten Runden zählen doppelt, so bleibt es bis zum Schluss offen. */
  get finale(): boolean {
    return this.round >= this.script.rounds - this.finaleRounds;
  }

  /** Faktor dieser Runde (im Endspurt 2). */
  get factor(): number {
    return this.finale ? 2 : 1;
  }

  /** Punkte gutschreiben (nie unter 0) und für die Anzeige der Runde merken. */
  protected pay(slot: Slot, points: number): void {
    this.board.add(slot, points);
    this.gains.set(slot, (this.gains.get(slot) ?? 0) + points);
  }

  /** Merkt eine aufgedeckte Gewohnheit; erst nach dem Aufdecken aufrufen. */
  protected note(slot: Slot, habit: number): void {
    this.habits.set(slot, [...(this.habits.get(slot) ?? []), habit]);
  }

  /** So lange läuft der Abschnitt schon (s). */
  get since(): number {
    return this.clock.time - this.from;
  }

  get leftS(): number {
    return Math.max(0, this.until - this.clock.time);
  }

  /** Rest des Abschnitts als Anteil, 1 am Anfang, 0 am Ende. */
  get leftShare(): number {
    return Math.min(1, this.leftS / Math.max(0.01, this.script.phases[this.index]?.s ?? 1));
  }

  hasChosen(slot: Slot): boolean {
    return this.#picks.has(slot) || (this.aimCounts && this.#picks.ofSlot(slot).aim !== null);
  }

  /** Worauf der eigene Stick zeigt, **nur** für diesen Platz selbst. */
  protected aimOf(slot: Slot): O | null {
    return this.#picks.ofSlot(slot).aim;
  }

  protected setAim(slot: Slot, option: O | null): void {
    this.#picks.aim(slot, option);
  }

  aim(slot: Slot, x: number, y: number): void {
    const index = stickIndex(x, y);
    this.setAim(slot, index === null ? null : (this.menu(slot)[index]?.id ?? null));
  }

  /** Knopf: mit `buttons` A oder B, sonst legt A fest, worauf der Stick zeigt. */
  press(slot: Slot, button: 'a' | 'b'): VoteEvent<P> | null {
    if (this.buttons) {
      const option = this.menu(slot)[button === 'a' ? 0 : 1];
      return option ? this.choose(slot, option.id) : null;
    }
    const aim = this.aimOf(slot);
    return button === 'a' && aim !== null ? this.choose(slot, aim) : null;
  }

  /** Legt eine Möglichkeit fest (auch angetippt), einmal je Abschnitt. */
  choose(slot: Slot, option: string): VoteEvent<P> | null {
    if (!this.asking || this.finished || !this.mayVote(slot)) return null;
    const found = this.menu(slot).find(({ id }) => id === option);
    if (!found || !this.#picks.pick(slot, found.id)) return null;
    const open = this.slots.some((other) => this.mayVote(other) && !this.#picks.has(other));
    if (!open) this.until = Math.min(this.until, this.clock.time + HURRY_S);
    return { type: 'chosen', slot };
  }

  step(dt: number): (VoteEvent<P> | E)[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    if (this.clock.time < this.until - TIME_EPSILON) return [];
    const before = this.phase;
    if (this.asking && before !== 'warten' && before !== 'ende') {
      const aims = new Map(this.slots.map((slot) => [slot, this.aimOf(slot)]));
      const picks = this.#picks.reveal();
      if (this.aimCounts) {
        for (const [slot, pick] of picks) picks.set(slot, pick ?? aims.get(slot) ?? null);
      }
      this.#shown = picks;
      this.decide(before, picks);
    }
    return this.advance();
  }

  /** Auswahl und eigene Wahl für den Controller von `slot`, nie für Bildschirm oder Bots. */
  secretOf(slot: Slot): MinigameSecret | null {
    if (this.index < 0 || this.finished || !this.slots.includes(slot)) return null;
    const options = this.menu(slot).map(({ id, icon, label }) => ({ id, icon, label }));
    if (options.length < 2) return null;
    const known = (id: O | null) => (options.some((option) => option.id === id) ? id : null);
    const open = this.asking && this.mayVote(slot);
    const { aim, pick } = this.#picks.ofSlot(slot);
    return {
      prompt: this.prompt(slot),
      options,
      aim: open && pick === null ? known(aim) : null,
      pick: known(open ? pick : (this.#shown.get(slot) ?? null)),
      locked: !open,
    };
  }

  private advance(): (VoteEvent<P> | E)[] {
    const { phases, rounds } = this.script;
    this.index = (this.index + 1) % phases.length;
    this.from = this.clock.time;
    if (this.index === 0) {
      this.round++;
      this.gains.clear();
    }
    const phase = phases[this.index];
    if (!phase || this.round >= rounds) {
      this.phase = 'ende';
      return [];
    }
    this.until += phase.s;
    this.phase = phase.name;
    // Ein neuer Wahl-Abschnitt: Die alte Wahl gehört nicht mehr dazu.
    if (phase.ask) this.#shown = new Map();
    return [{ type: 'phase', phase: phase.name }, ...this.enter(phase.name)];
  }
}

/** Zieht ein Ding nach Gewicht (Gewichte ≤ 0 nie, alle 0 = gleichverteilt). */
export function drawWeighted<T>(
  items: readonly T[],
  weight: (item: T) => number,
  rng: MinigameRng,
): T {
  const weights = items.map((item) => Math.max(0, weight(item)));
  let rest = rng.next() * weights.reduce((sum, value) => sum + value, 0);
  if (rest <= 0) return rng.pick(items);
  for (const [index, item] of items.entries()) {
    rest -= weights[index] ?? 0;
    if (rest <= 0) return item;
  }
  return rng.pick(items);
}

type AnyVote = VoteRules<string, string, unknown>;
export type Picks = ReadonlyMap<Slot, string | null>;

/** Vorstellungen eines Bots: Summe des Nutzens je Möglichkeit. */
interface Dreams {
  readonly slot: Slot;
  readonly options: readonly string[];
  readonly totals: number[];
  count: number;
}

const newDreams = (game: AnyVote, slot: Slot): Dreams => {
  const options = game.menu(slot).map(({ id }) => id);
  return { slot, options, totals: options.map(() => 0), count: 0 };
};

/**
 * Bot für geheime Wahlen: Wer nicht nachdenkt, folgt dem Bauchgefühl (`hunch`). Wer nachdenkt,
 * stellt sich einige Male vor, was die anderen aus dem Bauch heraus tun, und nimmt, was ihm dabei
 * am meisten bringt (`gain`). Manchmal rechnet er damit, dass die anderen das auch tun.
 */
export abstract class VoteBot<G extends AnyVote> extends KitBot<G> {
  private plan: { key: string; option: string | null; dreams: Dreams | null; at: number } | null =
    null;
  protected release = false;
  /** So viele Vorstellungen je Möglichkeit. */
  protected readonly dreams: number = 14;
  /** Anteil der Mitspieler, denen er dasselbe Nachdenken zutraut. */
  protected readonly respect: number = 0.35;
  /** Nachgedacht wird mit Wahrscheinlichkeit `judgement`^Mühe (höher = seltener). */
  protected readonly effort: number = 1;
  /**
   * 0 = immer das Beste nehmen. Sonst wird nach Nutzen^Schärfe gezogen: Wo zwei gleich Kluge sich
   * im Weg stehen, landen sie so nicht jedes Mal an derselben Stelle.
   */
  protected readonly sharpness: number = 0;

  /** Eigene Neigung von 0 bis 1, bleibt die ganze Partie gleich. */
  protected readonly temper = this.rng.next();

  /** Neigung eines Platzes: die eigene, sonst aus dem gelesen, was er schon gezeigt hat. */
  protected temperOf(game: G, slot: Slot): number {
    if (slot === this.slot) return this.temper;
    const shown = game.habits.get(slot) ?? [];
    const known = shown.length / (shown.length + 1);
    return this.rng.next() < known ? this.rng.pick(shown) : this.rng.next();
  }

  /** Schaut dieser Platz gerade hin? Den anderen traut man mittlere Aufmerksamkeit zu. */
  protected attentive(slot: Slot): boolean {
    return this.rng.next() < (slot === this.slot ? this.profile.awareness : 0.75);
  }

  /** Bauchgefühl eines Menschen auf diesem Platz, nur aus Sichtbarem (`null` = passt). */
  protected abstract hunch(game: G, slot: Slot, rng: MinigameRng): string | null;
  /** Was diese Wahl dem Platz brächte, wenn alle so wählen. */
  protected abstract gain(game: G, slot: Slot, picks: Picks): number;

  act(game: G): BotAction | null {
    if (this.release) {
      this.release = false;
      return { stick: { x: 0, y: 0 } };
    }
    if (!game.asking || !game.mayVote(this.slot)) return null;
    const key = `${String(game.round)} ${game.phase}`;
    if (this.plan?.key !== key) this.plan = { key, ...this.begin(game) };
    const { plan } = this;
    // Je Schritt eine Vorstellung: So ruckelt es auch auf langsamen Geräten nicht.
    if (plan.dreams && plan.dreams.count < this.dreams) this.dream(game, plan.dreams, this.respect);
    if (game.clock.time < plan.at) return null;
    if (plan.dreams) {
      plan.option = this.best(plan.dreams);
      plan.dreams = null;
    }
    return plan.option === null ? null : this.commit(game, plan.option);
  }

  private begin(game: G): { option: string | null; dreams: Dreams | null; at: number } {
    const { profile, rng } = this;
    const think = reactionSample(rng, profile.reactionMs) / 1000 + rng.next();
    const at = game.clock.time + Math.min(Math.max(0.1, game.leftS - 0.3), think);
    if (rng.next() < profile.lapse) return { option: null, dreams: null, at };
    if (rng.next() < profile.judgement ** this.effort) {
      return { option: null, dreams: newDreams(game, this.slot), at };
    }
    return { option: this.hunch(game, this.slot, rng), dreams: null, at };
  }

  /** Setzt die Wahl in Eingaben um. */
  protected commit(game: G, option: string): BotAction | null {
    if (game.hasChosen(this.slot)) return null;
    const index = game.menu(this.slot).findIndex(({ id }) => id === option);
    if (index < 0) return null;
    this.decisions++;
    if (game.buttons) return { press: [index === 0 ? 'a' : 'b'] };
    this.release = true;
    const stick = STICKS[index as 0 | 1 | 2 | 3];
    return { stick, press: ['a'] };
  }

  /** Eine Vorstellung davon, was die anderen tun, und was jede eigene Wahl dabei brächte. */
  private dream(game: G, dreams: Dreams, respect: number): void {
    const { rng } = this;
    const { slot, options, totals } = dreams;
    const picks = new Map<Slot, string | null>();
    for (const other of game.slots) {
      if (other === slot || !game.mayVote(other)) continue;
      if (rng.next() >= respect) picks.set(other, this.hunch(game, other, rng));
      else {
        const theirs = newDreams(game, other);
        for (let n = 0; n < 2; n++) this.dream(game, theirs, 0);
        picks.set(other, this.best(theirs));
      }
    }
    for (const [index, option] of options.entries()) {
      picks.set(slot, option);
      totals[index] = (totals[index] ?? 0) + this.gain(game, slot, picks);
    }
    dreams.count++;
  }

  /** Was in den Vorstellungen am meisten brachte (siehe `sharpness`). */
  private best({ options, totals }: Dreams): string | null {
    const { rng, sharpness } = this;
    const best = Math.max(...totals);
    if (sharpness > 0 && best > 0) {
      const weight = (index: number) => Math.max(0, (totals[index] ?? 0) / best) ** sharpness;
      return drawWeighted(options, (option) => weight(options.indexOf(option)), rng);
    }
    const winners = options.filter((_, index) => totals[index] === best);
    return winners.length > 0 ? rng.pick(winners) : null;
  }
}

/** `apply` für `kitBotAdapter`: Stick, A und B wie vom Controller. */
export function applyVote(game: AnyVote, slot: Slot, { stick, press }: BotAction): void {
  if (stick) game.aim(slot, stick.x, stick.y);
  for (const button of press ?? []) game.press(slot, button);
}
