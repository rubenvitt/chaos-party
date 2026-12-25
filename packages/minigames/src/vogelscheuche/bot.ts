/**
 * Bot für die Vogelscheuche: Krähen picken und heben den Kopf, sobald die Vogelscheuche nah kommt.
 * Schaut schon ein Freund hin, picken sie weiter. Die Vogelscheuche schleicht zur nächsten, die
 * gerade nicht hinsieht, und ruft „Buh“, wenn sie nah genug erstarrt.
 */
import {
  distance,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  stickOnto,
  stickTo,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { SCARE_RULES as R, ScareLogic, type Bird } from './logic.ts';

export class ScareBot extends KitBot<ScareLogic> {
  /** So nah darf sie heran, bevor diese Krähe aufschaut. */
  private readonly nerve = 2 + this.profile.awareness * 0.7;
  private lookUntil = 0;

  act(game: ScareLogic): BotAction | null {
    if (!this.looks()) return null;
    const bird = game.bird(this.slot);
    return bird ? this.peck(game, bird) : this.stalk(game);
  }

  private stalk(game: ScareLogic): BotAction {
    const { profile, rng } = this;
    const me = game.scarecrow;
    const now = game.clock.time;
    const near = game.birds
      .filter((bird) => !game.isAway(bird) && now >= bird.safeUntil)
      .map((bird) => ({ bird, d: distance(bird, me) - (bird.pecking ? 1.5 : 0) }))
      .sort((a, b) => a.d - b.d);
    const count = near.filter(({ bird }) => distance(bird, me) < R.boo - 0.15).length;
    const calls = count > 0 && now >= game.booReadyAt && rng.next() > 0.1 + profile.lapse * 5;
    const target = near[0]?.bird ?? { x: 0, z: 0 };
    const stick = stickTo(me, target, profile, rng, 0.1);
    return calls ? { stick, press: ['a'] } : { stick };
  }

  private peck(game: ScareLogic, me: Bird): BotAction {
    const { profile, rng } = this;
    const now = game.clock.time;
    const gap = distance(me, game.scarecrow);
    const guarded = game.birds.some((bird) => bird !== me && game.sees(bird));
    const boo = now >= game.booReadyAt - 0.4 && gap < R.boo + 0.5;
    if (boo && rng.next() < 0.25 + profile.awareness * 0.25) {
      const away = { x: me.x * 2 - game.scarecrow.x, z: me.z * 2 - game.scarecrow.z };
      return { stick: stickTo(me, away, profile, rng), release: ['a'] };
    }
    if (gap < this.nerve && !guarded && rng.next() < 0.3 + profile.awareness * 0.45) {
      this.lookUntil = now + 0.5 + rng.next() * 0.6;
    }
    if (now < this.lookUntil) {
      // Kurz hinschauen: Der Blick folgt dem Stick, darum rückt man ihr auf die Pelle.
      const { x, y } = stickTo(me, game.scarecrow, profile, rng, 0);
      return { stick: { x: x * 0.3, y: y * 0.3 }, release: ['a'] };
    }
    const corn = game.cornAt(me);
    if (corn && corn.grains > 0) return { stick: { x: 0, y: 0 }, hold: ['a'] };
    const goal = [...game.corn]
      .filter(({ grains }) => grains > 0)
      .map((plant) => {
        const risk = Math.max(0, 3 - distance(plant, game.scarecrow)) * profile.judgement;
        const crowd = game.birds.some((b) => b !== me && distance(b, plant) < 1.2) ? 1.5 : 0;
        return { plant, cost: distance(plant, me) + risk + crowd - plant.grains * 0.4 };
      })
      .sort((a, b) => a.cost - b.cost)[0]?.plant;
    const stick = goal ? stickOnto(me, goal, profile, rng, R.crow) : { x: 0, y: 0 };
    return { stick, release: ['a'] };
  }
}

/** Vogelscheuche für die Fairness-Prüfung (`soloHarness`). */
export const SCARE_BOT_ADAPTER = kitBotAdapter(ScareLogic, ScareBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('a') || action.hold?.includes('a')) game.press(slot);
    if (action.release?.includes('a')) game.release(slot);
  },
});

/** Krähe schaut nie auf / Vogelscheuche ruft nie. */
export const SCARE_INTRUDERS = [
  kitIntruder<ScareLogic>('blind', 'Schaut nie auf / ruft nie Buh', (game, slot, normal) => {
    const me = game.bird(slot);
    const action = normal.act(game);
    if (!me) return action?.stick ? { stick: action.stick } : null;
    const corn = game.cornAt(me);
    return corn && corn.grains > 0 ? { stick: { x: 0, y: 0 }, hold: ['a'] } : action;
  }),
];
