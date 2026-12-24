/**
 * Bot für Gießkannen-Garten: lenkt den Strahl zur lohnendsten eigenen Blume und gießt erst, wenn er
 * dort ist. Wer weniger aufpasst, lässt unterwegs laufen und düngt damit fremdes Unkraut.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  steerAim,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { GARTEN_RULES as R, GartenLogic, spotAt, type Flower, type Gardener } from './logic.ts';

export class GartenBot extends KitBot<GartenLogic> {
  private target: Flower | null = null;
  private spot = -2;
  private startAt = 0;
  private offset = { x: 0, y: 0 };
  private careful = true;
  private holding = false;
  private step = 0;

  act(game: GartenLogic): BotAction | null {
    const me = game.gardener(this.slot);
    if (!me || this.step++ % 4 !== 0) return null;
    const { profile, rng } = this;
    const now = game.clock.time;
    if (this.target?.spot !== this.spot) {
      this.target = this.choose(game, me);
      this.spot = this.target?.spot ?? -1;
      this.startAt = now + (profile.reactionMs / 1000) * 0.6;
      const blur = profile.aimNoise * 1.3;
      this.offset = { x: gaussian(rng) * blur, y: gaussian(rng) * blur };
      this.careful = rng.next() < profile.awareness;
      this.decisions++;
    }
    const spot = spotAt(this.spot);
    const goal = { x: spot.x + this.offset.x, y: spot.y + this.offset.y };
    const stick = now < this.startAt ? { x: 0, y: 0 } : steerAim(me, goal, profile, rng);
    const there = Math.hypot(me.dropX - spot.x, me.dropY - spot.y) < R.splash * 0.95;
    // Danebengezielt? Dann nach einer Weile nachbessern.
    if (!there && Math.hypot(goal.x - me.x, goal.y - me.y) < 0.2) this.target = null;
    const saves = me.dry || (me.tank < 0.1 && this.careful);
    const wants = !saves && (there || !this.careful) && now >= this.startAt;
    return { stick, ...this.press(wants) };
  }

  private press(on: boolean): BotAction {
    if (on === this.holding) return {};
    this.holding = on;
    return on ? { hold: ['a'] } : { release: ['a'] };
  }

  private choose(game: GartenLogic, me: Gardener): Flower | null {
    const rated = game.flowers
      .filter(({ owner }) => owner === this.slot)
      .map((flower) => {
        const { x, y } = spotAt(flower.spot);
        const reach = Math.hypot(x - me.x, y - me.y) / R.aimSpeed;
        const { bloom = 0, growS = 1 } = R.kinds[flower.kind] ?? {};
        const work = (1 - flower.growth) * growS + flower.weed * R.washS;
        const gain = R.stages - flower.stage + bloom;
        return { flower, worth: gain / (reach + work + 0.4) };
      })
      .sort((a, b) => b.worth - a.worth);
    const good = this.rng.next() < this.profile.judgement;
    return rated[good ? 0 : Math.floor(this.rng.next() * rated.length)]?.flower ?? null;
  }
}

/** Gießkannen-Garten für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const GARTEN_BOT_ADAPTER = kitBotAdapter(GartenLogic, GartenBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('a') || action.hold?.includes('a')) game.hold(slot, true);
    if (action.press?.includes('a') || action.release?.includes('a')) game.hold(slot, false);
  },
});

/** Zielt auf eine Blume, auf die `pick` zeigt, und gießt dabei immer. */
const waters = (id: string, label: string, own: boolean) =>
  kitIntruder<GartenLogic>(id, label, (game, slot, normal) => {
    if (own) return { ...normal.act(game), hold: ['a'], release: [] };
    const me = game.gardener(slot);
    const [flower] = game.flowers
      .filter(({ owner, weed }) => owner !== slot && weed < 1)
      .sort((a, b) => b.growth - a.growth);
    if (!me || !flower) return null;
    const { x, y } = spotAt(flower.spot);
    const gap = Math.max(1, Math.hypot(x - me.x, y - me.y));
    return { stick: { x: (x - me.x) / gap, y: (y - me.y) / gap }, hold: ['a'] };
  });
export const GARTEN_INTRUDERS = [
  waters('immer', 'Lässt das Wasser immer laufen', true),
  waters('unkraut', 'Gießt nur fremde Blumen', false),
];
