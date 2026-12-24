/**
 * Bot für Farbraupe: merkt sich die Folge Farbe für Farbe, sucht das nächste passende Blatt, das
 * lange genug so bleibt, und knabbert unterwegs an fremden Enden, wenn es sich lohnt.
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
import { RAUPEN_RULES as R, RaupenLogic, type Crawler, type Leaf } from './logic.ts';

const STILL = { x: 0, y: 0 };

export class RaupenBot extends KitBot<RaupenLogic> {
  private round = -1;
  private known: (number | null)[] = [];
  private goal: number | null = null;
  private step = -1;
  private want: number | null = null;
  /** Falsche Farben an dieser Stelle der Folge, und ob er gerade zugebissen hat. */
  private readonly tried = new Set<number>();
  private ate = false;

  act(game: RaupenLogic): BotAction | null {
    const me = game.crawler(this.slot);
    const now = game.clock.time;
    if (!me || !this.looks() || now < me.busyUntil) return null;
    if (this.round !== game.round) this.read(game);
    if (this.bites(game, me, now)) return { press: ['a'] };
    if (game.showing)
      return { stick: stickTo(me, { x: me.x * 0.6, z: 0 }, this.profile, this.rng) };
    if (this.step !== me.step) {
      this.step = me.step;
      this.goal = null;
      this.tried.clear();
      this.want = this.recall(me);
    } else if (this.ate) {
      // Es hat nicht geklappt: diese Farbe war es nicht.
      if (this.want !== null) this.tried.add(this.want);
      this.want = this.recall(me);
      this.goal = null;
    }
    this.ate = false;
    let leaf = game.leaves.find(({ id }) => id === this.goal);
    if (leaf?.kind !== this.want || !game.grown(leaf)) {
      leaf = this.choose(game, me, now);
      this.goal = leaf?.id ?? null;
      this.decisions++;
    }
    if (!leaf) return { stick: STILL };
    const gap = distance(me, leaf);
    // Das falsche Blatt daneben träfe es sonst zuerst.
    const nearest = game.leaves.every(
      (other) => other === leaf || !game.grown(other) || distance(me, other) > gap,
    );
    if (gap < R.reach - 0.2 && nearest && this.rng.next() > this.profile.lapse) {
      this.ate = true;
      return { press: ['a'], stick: STILL };
    }
    return { stick: stickTo(me, leaf, this.profile, this.rng, 0.1) };
  }

  private read(game: RaupenLogic): void {
    this.round = game.round;
    this.step = -1;
    const chance = recallChance(this.profile, R.length - 0.5);
    this.known = game.sequence.map((kind) => (this.rng.next() < chance ? kind : null));
  }

  /** Vergessen? Dann rät er, aber nie dieselbe Farbe wie eben. */
  private recall(me: Crawler): number | null {
    const known = this.known[me.step];
    if (known !== null && known !== undefined && !this.tried.has(known)) return known;
    const last = this.known[me.step - 1];
    const kinds = Array.from({ length: R.kinds }, (_, kind) => kind);
    const left = kinds.filter((kind) => kind !== last && !this.tried.has(kind));
    return left.length > 0 ? this.rng.pick(left) : null;
  }

  private choose(game: RaupenLogic, me: Crawler, now: number): Leaf | undefined {
    const { profile, rng } = this;
    const fits = game.leaves
      .filter((leaf) => {
        if (leaf.kind !== this.want || !game.grown(leaf)) return false;
        const there = distance(me, leaf) / R.speed + 0.2;
        return rng.next() > profile.awareness || now + there < leaf.turnAt;
      })
      .sort((a, b) => distance(me, a) - distance(me, b));
    return fits[rng.next() < profile.judgement ? 0 : Math.min(1, fits.length - 1)];
  }

  private bites(game: RaupenLogic, me: Crawler, now: number): boolean {
    const victim = now >= me.biteAt ? game.tailNear(me) : null;
    if (!victim || (!game.showing && this.leafNear(game, me))) return false;
    const ahead = game.board.get(victim.slot) >= game.board.get(this.slot);
    const wish = (this.profile.mischief ?? 0) + (ahead ? 0.5 : 0.25);
    return this.rng.next() < wish * this.profile.awareness;
  }

  /** Liegt ein Blatt in Reichweite, fräße er das statt des Endes. */
  private leafNear(game: RaupenLogic, me: Crawler): boolean {
    return game.leaves.some((leaf) => game.grown(leaf) && distance(me, leaf) < R.reach);
  }
}

/** Farbraupe für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const FRESS_BOT_ADAPTER = kitBotAdapter(RaupenLogic, RaupenBot, {
  apply: (game, slot, { press, stick }) => {
    if (stick) game.setStick(slot, stick.x, stick.y);
    if (press?.includes('a')) game.eat(slot);
  },
});

export const FRESS_INTRUDERS = [
  kitIntruder<RaupenLogic>('knabberer', 'Frisst nur fremde Enden', (game, slot) => {
    const me = game.crawler(slot);
    if (!me) return null;
    if (game.tailNear(me)) return { press: ['a'] };
    const lead = [...game.crawlers]
      .filter((other) => other !== me)
      .sort((a, b) => b.tail.length - a.tail.length)[0];
    const end = lead?.tail.at(-1);
    if (!end) return null;
    const gap = Math.max(0.1, distance(me, end));
    return { stick: { x: (end.x - me.x) / gap, y: (end.z - me.z) / gap } };
  }),
];
