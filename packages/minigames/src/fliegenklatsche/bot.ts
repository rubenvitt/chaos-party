/**
 * Bot für Fliegenklatsche: sucht die lohnendste Fliege, fährt schnell hin und schleicht das letzte
 * Stück. Ungeduldige vergessen das Schleichen, Unaufmerksame verwechseln Wespen mit Fliegen.
 */
import {
  KitBot,
  distance,
  gaussian,
  kitBotAdapter,
  kitIntruder,
  stickTo,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { FLIEGEN_RULES as R, FliegenLogic, fatness, type Insect, type Swatter } from './logic.ts';

export class FliegenBot extends KitBot<FliegenLogic> {
  private target: number | null = null;
  private sneaky = true;
  private offset = 0;
  private swatAt: number | null = null;
  /** Ruhige Hand: Die Klatsche schwebt, statt zu laufen. */
  private readonly calm = { ...this.profile, aimNoise: this.profile.aimNoise * 0.5 };
  private tick = 0;
  /** Nach dem eigenen Schlag erst schauen, was passiert ist (auch mit langsamer Leitung). */
  private restUntil = 0;

  act(game: FliegenLogic): BotAction | null {
    const me = game.swatter(this.slot);
    const now = game.clock.time;
    if (!me || this.tick++ % 4 !== 0) return null;
    let goal = game.insects.find((insect) => insect.id === this.target);
    if (!goal || !game.sits(goal)) {
      goal = this.choose(game, me, now);
      this.target = goal?.id ?? null;
      this.swatAt = null;
      this.decisions++;
      this.sneaky = this.rng.next() > this.profile.falseStart * 0.4;
      this.offset = gaussian(this.rng) * this.profile.aimNoise * 0.9;
    }
    if (!goal) return { stick: { x: 0, y: 0 } };
    const gap = distance(me, goal);
    const aim = { x: goal.x + this.offset, z: goal.z + this.offset * 0.5 };
    const stick = stickTo(me, aim, this.calm, this.rng, 0.12);
    const creep = this.sneaky && gap < R.hearing + 0.8;
    const pace = creep ? (R.loudSpeed / R.speed) * 0.86 : 1;
    const soft = { x: stick.x * pace, y: stick.y * pace };
    if (gap > R.hitRadius * 0.75) return { stick: soft };
    this.swatAt ??= now + (this.profile.reactionMs / 1000) * 0.2;
    if (now < this.swatAt || now < Math.max(me.readyAt, this.restUntil))
      return { stick: { x: 0, y: 0 } };
    this.swatAt = null;
    this.restUntil = now + 0.25;
    return { stick: { x: 0, y: 0 }, press: ['a'] };
  }

  private choose(game: FliegenLogic, me: Swatter, now: number): Insect | undefined {
    const rated = game.insects
      .filter((insect) => {
        this.senses.see(insect.id, insect.landAt);
        if (!game.sits(insect) || !this.senses.noticed(insect.id, now)) return false;
        // Mancher hält eine Wespe für eine Fliege.
        return !insect.wasp || !this.senses.noticed(insect.id, now, true);
      })
      .map((insect) => {
        const worth = R.worth[fatness(insect)] + 0.6;
        return { insect, worth: worth / (distance(me, insect) / R.speed + 0.9) };
      })
      .sort((a, b) => b.worth - a.worth);
    const wise = this.rng.next() < this.profile.judgement;
    return rated[wise ? 0 : Math.floor(this.rng.next() * rated.length)]?.insect;
  }
}

/** Fliegenklatsche für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const FLIEGEN_BOT_ADAPTER = kitBotAdapter(FliegenLogic, FliegenBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('a')) game.swat(slot);
  },
});

/** Störer: fährt immer mit vollem Stick. */
export const FLIEGEN_INTRUDERS = [
  kitIntruder<FliegenLogic>('trampel', 'Trampel (schleicht nie)', (game, _slot, normal) => {
    const action = normal.act(game);
    const { x, y } = action?.stick ?? { x: 0, y: 0 };
    const length = Math.hypot(x, y);
    return length > 0 ? { ...action, stick: { x: x / length, y: y / length } } : action;
  }),
];
