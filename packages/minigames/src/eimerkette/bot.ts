/**
 * Bot der Eimerkette: Eine Person füllt am Brunnen und wirft, die andere fängt und gießt. Wer gerade
 * nichts zu tun hat und jemanden mit vollem Eimer in der Nähe sieht, piekst hinein.
 */
import {
  distance,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  stickTo,
  type BotAction,
  type Point,
} from '@chaos-party/minigame-kit';
import { BUCKET_RULES as R, BucketLogic, type Carrier } from './logic.ts';

export class BucketBot extends KitBot<BucketLogic> {
  private prey: Carrier | null = null;
  private preyUntil = 0;

  act(game: BucketLogic): BotAction | null {
    this.settle(0.5);
    if (!this.looks()) return null;
    const { profile, rng } = this;
    const me = game.carrier(this.slot);
    if (!me) return null;
    const mate = game.carriers.find((who) => who.side === me.side && who !== me);
    const helper = mate && game.awake(mate.slot) ? mate : null;
    const house = game.house(me.side);
    const slip = rng.next() < profile.lapse;
    if (me.water > 0) {
      const home = distance(me, house) < R.houseReach * 0.92;
      const useful = game.burning[me.side] >= 2 || me.hole;
      if (home && useful && !slip) return this.tap({ x: 0, y: 0 });
      const gap = helper ? distance(helper, me) : 99;
      const closer = helper && distance(helper, house) < distance(me, house) - 1.5;
      if (helper && helper.water <= 0 && closer && gap < R.throwR * 0.95 && !slip) {
        const still = Math.hypot(helper.stickX, helper.stickY) < 0.5;
        if (still || rng.next() > profile.judgement) return this.tap({ x: 0, y: 0 });
      }
      return { stick: home ? { x: 0, y: 0 } : stickTo(me, spotAt(house, me), profile, rng) };
    }
    const hunt = this.hunt(game, me);
    if (hunt) return hunt;
    // Kommt gleich ein Eimer, bleibt man stehen und fängt.
    const incoming = game.flying.find(({ to }) => to === me.slot);
    if (incoming) return { stick: stickTo(me, incoming.at, profile, rng, 0.4) };
    const waits = helper && this.isCatcher(game, me, helper);
    if (waits) {
      const at = { x: house.x * 0.86, z: me.slot % 2 ? 0.7 : -0.7 };
      return { stick: stickTo(me, at, profile, rng, 0.35) };
    }
    if (distance(me, R.well) < R.wellReach * 0.95 && !slip) return this.tap({ x: 0, y: 0 });
    return { stick: stickTo(me, R.well, profile, rng) };
  }

  private tap(stick: { x: number; y: number }): BotAction {
    this.decisions++;
    return { stick, press: ['a'] };
  }

  /** Näher am Haus = fängt; hat die andere Person schon Wasser, wartet man auch. */
  private isCatcher(game: BucketLogic, me: Carrier, mate: Carrier): boolean {
    const house = game.house(me.side);
    const [ours, theirs] = [distance(me, house), distance(mate, house)];
    return ours < theirs || (ours === theirs && me.slot < mate.slot);
  }

  private hunt(game: BucketLogic, me: Carrier): BotAction | null {
    const { profile, rng } = this;
    const now = game.clock.time;
    const open = (who: Carrier) => who.side !== me.side && who.water > 0 && !who.hole;
    if (now >= this.preyUntil) {
      const near = game.carriers.filter((who) => open(who) && distance(who, me) < 2.6);
      const wants = near.length > 0 && rng.next() < 0.45 + profile.judgement * 0.3;
      this.prey = wants ? (near[0] ?? null) : null;
      this.preyUntil = now + (wants ? 1.1 : 0.8);
    }
    const { prey } = this;
    if (!prey || !open(prey)) return null;
    if (distance(prey, me) < R.pokeR * 0.9 && distance(me, R.well) > R.wellReach)
      return this.tap(stickTo(me, prey, profile, rng));
    return { stick: stickTo(me, prey, profile, rng) };
  }
}

/** Nicht ins Haus hinein, sondern davor. */
function spotAt(house: Point, me: Point): Point {
  return { x: house.x * 0.87, z: Math.max(-1, Math.min(1, me.z)) };
}

/** Eimerkette für die Fairness-Prüfung (`pairHarness`). */
export const BUCKET_BOT_ADAPTER = kitBotAdapter(BucketLogic, BucketBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('a')) game.press(slot);
  },
});

/** Jagt nur Eimer von drüben und trägt nie Wasser. */
export const BUCKET_INTRUDERS = [
  kitIntruder<BucketLogic>('piekser', 'Piekst nur', (game, slot, normal) => {
    const me = game.carrier(slot);
    if (!me || me.water > 0) return normal.act(game);
    const prey = game.carriers.find((who) => who.side !== me.side && who.water > 0 && !who.hole);
    if (!prey) return { stick: { x: 0, y: 0 } };
    const far = distance(prey, me) || 1;
    const stick = { x: (prey.x - me.x) / far, y: (prey.z - me.z) / far };
    return far < R.pokeR ? { stick, press: ['a'] } : { stick };
  }),
];
