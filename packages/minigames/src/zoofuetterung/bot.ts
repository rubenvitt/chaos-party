/**
 * Bot für Zoofütterung: sucht das nächste Tier, das sein Futter mag, zielt und wartet, bis der Affe
 * nicht im Weg ist. Neulinge werfen auch dann oder treffen daneben. Bananen gehen an den Affen.
 */
import {
  KitBot,
  gaussian,
  kitBotAdapter,
  kitIntruder,
  reactionSample,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { ZOO_RULES as R, ZooLogic, penX, type Keeper } from './logic.ts';

export class ZooBot extends KitBot<ZooLogic> {
  private state = '';
  private actAt = 0;
  private pen = -1;
  private off = 0;
  private careful = true;

  act(game: ZooLogic): BotAction | null {
    const { profile, rng } = this;
    const me = game.keeper(this.slot);
    if (!me) return null;
    const now = game.clock.time;
    const wants = game.pens.map(({ want }) => want).join('');
    const state = `${me.food} ${me.readyAt} ${wants}`;
    if (state !== this.state) {
      this.state = state;
      this.actAt = now + reactionSample(rng, profile.reactionMs) / 1000;
      this.pen = this.choose(game, me);
      this.off = gaussian(rng) * profile.aimNoise * 2.2;
      this.careful = rng.next() < profile.awareness;
    }
    if (now < this.actAt || now < me.readyAt || !this.looks()) return null;
    if (me.food === R.banana) return this.treat(game, me);
    if (this.pen < 0) {
      this.decisions++;
      return { stick: { x: 0, y: 0 }, press: ['b'] };
    }
    const gap = penX(this.pen) + this.off - me.aim.x;
    if (Math.abs(gap) > 0.35) return { stick: this.slide(gap) };
    if (this.careful && this.blocked(game, me)) return { stick: { x: 0, y: 0 } };
    this.decisions++;
    return { stick: { x: 0, y: 0 }, press: ['a'] };
  }

  private slide(gap: number) {
    const pull = Math.min(1, Math.max(0.3, Math.abs(gap) / 2.4));
    return { x: Math.sign(gap) * pull, y: 0 };
  }

  private blocked(game: ZooLogic, me: Keeper): boolean {
    if (game.full) return false;
    const x = me.x + (me.aim.x - me.x) * R.monkeyShare;
    return Math.abs(x - game.monkeyX(R.flightS * R.monkeyShare)) < R.monkeyReach + 0.15;
  }

  /** Banane: dorthin zielen, wo der Affe gleich ist, und werfen, wenn er kommt. */
  private treat(game: ZooLogic, me: Keeper): BotAction {
    if (game.full || this.rng.next() < 0.02) return { press: ['b'] };
    const wanted = me.x * 0.5;
    const gap = wanted - me.aim.x;
    if (Math.abs(gap) > 0.5) return { stick: this.slide(gap) };
    const x = me.x + (me.aim.x - me.x) * R.monkeyShare;
    const miss = gaussian(this.rng) * this.profile.aimNoise * 1.6;
    const hit = Math.abs(x + miss - game.monkeyX(R.flightS * R.monkeyShare)) < R.monkeyReach * 0.8;
    return { stick: { x: 0, y: 0 }, ...(hit ? { press: ['a'] as const } : {}) };
  }

  private choose(game: ZooLogic, me: Keeper): number {
    const { profile, rng } = this;
    const now = game.clock.time;
    const slip = rng.next() < (1 - profile.judgement) * 0.15;
    const fits = game.pens.filter(
      ({ since, want }) => (slip || want === me.food) && now > since - 1,
    );
    const price = ({ index, since }: (typeof fits)[number]) =>
      Math.abs(penX(index) - me.aim.x) - (now - since > R.hungryS - 1 ? 4 * profile.judgement : 0);
    return fits.sort((a, b) => price(a) - price(b))[0]?.index ?? -1;
  }
}

export const ZOO_BOT_ADAPTER = kitBotAdapter(ZooLogic, ZooBot, {
  apply: (game, slot, { press, stick }) => {
    if (stick) game.steer(slot, stick.x);
    if (press?.includes('b')) game.swap(slot);
    if (press?.includes('a')) game.toss(slot);
  },
});

export const ZOO_INTRUDERS = [
  kitIntruder<ZooLogic>('wahllos', 'Tauscht nie und wirft alles', (game, slot, normal) => {
    const action = normal.act(game);
    if (!action?.press?.includes('b')) return action;
    return (game.keeper(slot)?.readyAt ?? 0) <= game.clock.time ? { press: ['a'] } : null;
  }),
];
