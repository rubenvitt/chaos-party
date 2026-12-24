/**
 * Bot für Hütchen-Huhn: verfolgt das goldene und ein gewöhnliches Ei mit den Augen. Bei jedem Tausch
 * kann er den Falschen weiterverfolgen, umso eher, je schneller das Huhn mischt. Ist es am Goldei
 * voll, nehmen gute Bots lieber das andere.
 */
import {
  distance,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  recallChance,
  stickTo,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { HuhnLogic, type Content, type Pot } from './logic.ts';

const STILL = { x: 0, y: 0 };

export class HuhnBot extends KitBot<HuhnLogic> {
  private round = -1;
  /** Welcher Topf wohl welches Ei hat (Topf-Kennung). */
  private readonly belief = new Map<Content, number>();
  private seenSwap = -1;
  private goal: number | null = null;
  private startAt = 0;
  private lean = 0;

  act(game: HuhnLogic): BotAction | null {
    const { profile, rng } = this;
    const { phase, round } = game.rounds;
    const now = game.clock.time;
    if (phase === 'zeigen') {
      if (this.round !== round) this.look(game, round);
      this.track(game);
      // Schon einmal vor die Mitte stellen.
      return this.looks() ? { stick: this.walk(game, { x: this.lean, z: -2 }, 0.4) } : null;
    }
    if (phase !== 'fragen') return this.looks() ? { stick: STILL } : null;
    if (this.goal === null) {
      // Aus den Augen verloren? Dann irgendein Topf.
      this.goal = this.belief.get('gold') ?? rng.pick(game.pots).id;
      this.startAt = now + profile.reactionMs / 1000;
      this.decisions++;
    }
    if (now < this.startAt || !this.looks()) return null;
    if (rng.next() < profile.judgement * 0.5) this.reconsider(game);
    const pot = game.pots.find(({ id }) => id === this.goal);
    return pot ? { stick: this.walk(game, game.spot(pot), 0.9) } : null;
  }

  private walk(game: HuhnLogic, to: { x: number; z: number }, stopAt: number) {
    const me = game.runner(this.slot);
    return me ? stickTo(me, to, this.profile, this.rng, stopAt) : STILL;
  }

  private look(game: HuhnLogic, round: number): void {
    this.round = round;
    this.seenSwap = -1;
    this.goal = null;
    this.lean = (this.rng.next() - 0.5) * 4;
    this.belief.clear();
    const chance = recallChance(this.profile, 3);
    for (const { content, id } of game.pots) {
      if (this.rng.next() < chance) this.belief.set(content, id);
    }
  }

  private track({ swap, swapS }: HuhnLogic): void {
    if (!swap || swap.index === this.seenSwap) return;
    this.seenSwap = swap.index;
    const slip = (1.02 - this.profile.awareness) * (0.2 / swapS);
    for (const [content, id] of this.belief) {
      const other = swap.a.id === id ? swap.b.id : swap.b.id === id ? swap.a.id : null;
      if (other !== null && this.rng.next() < slip) this.belief.set(content, other);
    }
  }

  /** Drängeln sich schon zwei am Goldei, bringt das andere Ei allein mehr. */
  private reconsider(game: HuhnLogic): void {
    const spare = this.belief.get('ei');
    const crowd = (id: number | undefined) => {
      const pot = game.pots.find((entry) => entry.id === id);
      if (!pot) return 9;
      const others = game.runners.filter(({ slot }) => slot !== this.slot);
      return others.filter((runner) => distance(runner, game.spot(pot)) < 1.6).length;
    };
    if (spare === undefined || this.goal === spare) return;
    if (crowd(this.goal ?? undefined) < 2 || crowd(spare) > 0) return;
    this.goal = spare;
    this.decisions++;
  }
}

/** Hütchen-Huhn für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const HUHN_BOT_ADAPTER = kitBotAdapter(HuhnLogic, HuhnBot, {
  apply: (game, slot, { stick }) => {
    if (stick) game.setStick(slot, stick.x, stick.y);
  },
});

const goTo = (game: HuhnLogic, slot: number, pot: Pot | undefined): BotAction => {
  const me = game.runners.find((runner) => runner.slot === slot);
  if (!pot || !me) return { stick: STILL };
  const at = game.spot(pot);
  const gap = distance(me, at);
  return { stick: gap < 0.95 ? STILL : { x: (at.x - me.x) / gap, y: (at.z - me.z) / gap } };
};

export const HUHN_INTRUDERS = [
  kitIntruder<HuhnLogic>('stur', 'Läuft immer zum Topf in der Mitte', (game, slot) => {
    if (game.rounds.phase !== 'fragen') return { stick: STILL };
    return goTo(
      game,
      slot,
      game.pots.find(({ place }) => place === 2),
    );
  }),
  kitIntruder<HuhnLogic>('klette', 'Läuft dem Stärksten hinterher', (game, slot) => {
    if (game.rounds.phase !== 'fragen') return { stick: STILL };
    const lead = game.runners.find((runner) => runner.slot !== slot);
    return goTo(game, slot, (lead && game.potAt(lead)) ?? undefined);
  }),
];
