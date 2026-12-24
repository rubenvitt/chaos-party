/**
 * Bot für Spieluhr-Tanzfläche: läuft gegen die Drehung zum Rampenlicht, rempelt, wer im Weg steht
 * (am liebsten nach außen), und rennt zur Mitte, sobald er das Stocken der Musik bemerkt.
 */
import {
  KitBot,
  distance,
  isOut,
  isSafe,
  kitBotAdapter,
  kitIntruder,
  stickTo,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { UHR_RULES as R, UhrLogic, type Dancer } from './logic.ts';

const CENTRE = { x: 0, z: 0 };

export class UhrBot extends KitBot<UhrLogic> {
  act(game: UhrLogic): BotAction | null {
    const me = game.dancer(this.slot);
    const now = game.clock.time;
    if (!me || isOut(me) || !this.looks()) return null;
    this.decisions++;
    const { profile, rng } = this;
    if (game.phase === 'stall') this.senses.see(game.stalls, now);
    const alarmed = game.phase !== 'play' && this.senses.noticed(game.stalls, now, true);
    if (alarmed) return { stick: stickTo(me, CENTRE, profile, rng, R.hub + 0.4) };
    const smart = rng.next() < profile.judgement;
    const prey = this.prey(game, me, now, smart);
    if (prey && rng.next() > profile.lapse * 2) {
      return { stick: stickTo(me, prey, profile, rng, 0), press: ['a'] };
    }
    // Die Scheibe trägt einen weg: gutes Urteil hält dagegen.
    const drift = smart ? game.spin * 0.25 : 0;
    const to = { x: game.light.x - me.z * drift, z: game.light.z + me.x * drift };
    return { stick: stickTo(me, to, profile, rng, 0.2) };
  }

  private prey(game: UhrLogic, me: Dancer, now: number, smart: boolean): Dancer | undefined {
    if (now < me.dashReadyAt) return undefined;
    return game.dancers.find((who) => {
      const gap = distance(who, me);
      if (who === me || isOut(who) || isSafe(who, now) || gap > 1.9) return false;
      const outward = Math.hypot(who.x, who.z) - Math.hypot(me.x, me.z);
      const rival = distance(who, game.light) < R.lightRadius;
      return smart ? outward > 0.2 || rival : this.rng.next() < 0.4;
    });
  }
}

/** Spieluhr-Tanzfläche für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const UHR_BOT_ADAPTER = kitBotAdapter(UhrLogic, UhrBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('a')) game.dash(slot);
  },
});

/** Störer: bleibt an der Ballerina und wartet dort jeden Ruck ab. */
export const UHR_INTRUDERS = [
  kitIntruder<UhrLogic>('klammer', 'Klammeraffe (immer an der Ballerina)', (game, slot) => {
    const me = game.dancer(slot);
    if (!me) return null;
    const gap = Math.max(1, Math.hypot(me.x, me.z));
    return { stick: { x: -me.x / gap, y: -me.z / gap } };
  }),
];
