/**
 * Bot für Papierflieger-Post: rechnet Zug und Wind voraus und dreht zum lohnendsten Kasten. Wie
 * genau er beides einschätzt, hängt am Können.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { POST_RULES as R, PostLogic, type Letterbox, type Sender } from './logic.ts';

const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));

/** Winkel, mit dem ein in `inS` Sekunden geworfener Flieger den Kasten trifft. */
export function leadAngle(
  game: PostLogic,
  me: Sender,
  box: Letterbox,
  { inS = 0, lead = 1, wind = 1 } = {},
): number | null {
  let angle = 0;
  for (let round = 0; round < 6; round++) {
    const flight = PostLogic.flightS(angle);
    const boxX = box.x + game.direction * R.trainSpeed * (flight + inS) * lead;
    if (Math.abs(boxX) > (R.boxes * R.gap) / 2) return null;
    const drift = 0.5 * game.wind * wind * flight * flight;
    const slope = (boxX - drift - me.x) / (R.trackZ - R.startZ);
    angle = Math.atan(slope);
    if (Math.abs(angle) > R.maxAngle) return null;
  }
  return angle;
}

export class PostBot extends KitBot<PostLogic> {
  private box: Letterbox | null = null;
  private throwAt = 0;
  private guess = { lead: 1, wind: 1 };
  private slip = 0;
  private step = 0;

  act(game: PostLogic): BotAction | null {
    const me = game.sender(this.slot);
    if (!me || this.step++ % 3 !== 0) return null;
    const { profile, rng } = this;
    const now = game.clock.time;
    if (!this.box) {
      this.box = this.choose(game, me);
      if (!this.box) return { stick: { x: 0, y: 0 } };
      this.throwAt = now + (profile.reactionMs / 1000) * 1.2;
      const doubt = profile.aimNoise;
      this.guess = { lead: 1 + gaussian(rng) * doubt * 0.6, wind: 1 + gaussian(rng) * doubt * 1.6 };
      this.slip = gaussian(rng) * profile.aimNoise * 0.09;
      this.decisions++;
    }
    const angle = leadAngle(game, me, this.box, this.guess);
    if (angle === null || game.isClosed(this.box)) {
      this.box = null;
      return { stick: { x: 0, y: 0 } };
    }
    const gap = angle + this.slip - me.aim;
    const x = Math.abs(gap) < 0.02 ? 0 : clamp(gap * 3.5, 1);
    if (Math.abs(gap) > 0.04 || now < this.throwAt || now < me.readyAt)
      return { stick: { x, y: 0 } };
    this.box = null;
    return { stick: { x: 0, y: 0 }, press: ['a'] };
  }

  private choose(game: PostLogic, me: Sender): Letterbox | null {
    const rated = game.boxes
      .filter((box) => !game.isClosed(box))
      .flatMap((box) => {
        const angle = leadAngle(game, me, box, { inS: 0.4 });
        if (angle === null) return [];
        const effort = Math.abs(angle - me.aim) / R.turn + PostLogic.flightS(angle) * 0.4;
        return [{ box, worth: box.value / (effort + 0.8) }];
      })
      .sort((a, b) => b.worth - a.worth);
    if (rated.length === 0) return null;
    return (
      (this.rng.next() < this.profile.judgement ? rated[0] : this.rng.pick(rated))?.box ?? null
    );
  }
}

/** Papierflieger-Post für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const POST_BOT_ADAPTER = kitBotAdapter(PostLogic, PostBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x);
    if (action.press?.includes('a')) game.throwPlane(slot);
  },
});

/** Zielt auf den nächsten Kasten, ohne Zug oder Wind einzurechnen. */
const naive = (id: string, label: string, guess: { lead: number; wind: number }) =>
  kitIntruder<PostLogic>(id, label, (game, slot) => {
    const me = game.sender(slot);
    if (!me) return null;
    const angles = game.boxes
      .filter((box) => !game.isClosed(box))
      .flatMap((box) => leadAngle(game, me, box, guess) ?? [])
      .sort((a, b) => Math.abs(a - me.aim) - Math.abs(b - me.aim));
    const [angle] = angles;
    if (angle === undefined) return null;
    const gap = angle - me.aim;
    if (Math.abs(gap) < 0.05) return { stick: { x: 0, y: 0 }, press: ['a'] };
    return { stick: { x: clamp(gap * 5, 1), y: 0 } };
  });
export const POST_INTRUDERS = [
  naive('ohne-wind', 'Vergisst den Wind', { lead: 1, wind: 0 }),
  naive('direkt', 'Zielt direkt auf den Kasten', { lead: 0, wind: 1 }),
];
