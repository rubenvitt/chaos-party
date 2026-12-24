/**
 * Bot für den Spielzeugkran: sucht die höchste Stelle, an der seine Kiste noch sicher liegt, fährt
 * darüber, wartet das Pendeln ab und lässt los.
 */
import {
  balanceStack,
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  landingY,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { KRAN_RULES as R, KranLogic, type Crane } from './logic.ts';

/** Stellen über dem Turm mit Punkten und Reserve. */
export function spots(game: KranLogic, w: number) {
  const list: { x: number; layer: number; slack: number }[] = [];
  for (let x = -1.7; x <= 1.7; x += 0.1) {
    const y = landingY(game.tower, x, w);
    if (y === null) continue;
    const layer = Math.round((y - R.pallet.h) / R.crateH) + 1;
    const crate = { id: -1, slot: null, layer, x, y, w, h: R.crateH };
    list.push({ x, layer, slack: balanceStack([...game.tower, crate]).slack });
  }
  return list;
}

const fallS = (game: KranLogic) =>
  Math.sqrt((2 * Math.max(0.2, R.hang - game.height - R.pallet.h)) / R.gravity);

export class KranBot extends KitBot<KranLogic> {
  private goal: { x: number; tower: number } | null = null;
  private slip = 0;
  private steps = 0;

  act(game: KranLogic): BotAction | null {
    const me = game.crane(this.slot);
    if (!me) return null;
    if (me.load === null) {
      this.goal = null;
      return null;
    }
    // Hat sich der Turm geändert, plant er beim nächsten Hinsehen neu.
    const looking = this.looks();
    if (looking && this.goal?.tower !== game.tower.length) {
      this.goal = { x: this.choose(game, me.load), tower: game.tower.length };
      this.slip = gaussian(this.rng) * (0.03 + this.profile.aimNoise * 0.2);
      this.decisions++;
    }
    if (!this.goal) return null;
    const lands = me.x + me.sway + (me.vx + me.swayV) * (R.drag * fallS(game) + 0.05);
    const off = this.goal.x + this.slip - lands;
    const calm = Math.abs(me.vx) < 0.35 && Math.abs(me.swayV) < 0.5 + this.profile.aimNoise * 3;
    if (Math.abs(off) < 0.09 && calm && !game.driving) {
      this.decisions++;
      this.goal = null;
      return { press: ['a'], stick: { x: 0, y: 0 } };
    }
    return this.steps++ % 6 === 0 ? { stick: { x: this.steer(me), y: 0 } } : null;
  }

  private steer(me: Crane): number {
    const off = (this.goal?.x ?? 0) + this.slip - me.x - me.sway * 0.3;
    const stick = off * 1.1 - me.vx * 0.12 + gaussian(this.rng) * this.profile.aimNoise * 0.25;
    return Math.max(-1, Math.min(1, stick));
  }

  private choose(game: KranLogic, w: number): number {
    const { profile, rng } = this;
    const need = 0.12 + profile.aimNoise * 0.4;
    const rated = spots(game, w).map(({ layer, slack, x }) => {
      const seen = slack + gaussian(rng) * profile.aimNoise * 0.2;
      const safe = Math.max(0, Math.min(1, (seen + 0.05) / need));
      const own = game.pending(this.slot) * profile.judgement;
      const gain = layer + (layer === R.layers ? R.bonus : 0);
      // Bei Gleichstand lieber mittig als am Rand der Palette.
      return { x, worth: safe * gain - (1 - safe) * own - Math.abs(x) * 0.05 };
    });
    return rated.sort((a, b) => b.worth - a.worth)[0]?.x ?? 0;
  }
}

/** Spielzeugkran für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const KRAN_BOT_ADAPTER = kitBotAdapter(KranLogic, KranBot, {
  apply: (game, slot, { press, stick }) => {
    if (stick) game.setStick(slot, stick.x);
    if (press?.includes('a')) game.drop(slot);
  },
});

export const KRAN_INTRUDERS = [
  kitIntruder<KranLogic>('mitte', 'Wirft alles in die Mitte', (game, slot) => {
    const me = game.crane(slot);
    if (!me) return null;
    const stick = { x: Math.max(-1, Math.min(1, -me.x * 1.2)), y: 0 };
    return Math.abs(me.x + me.sway) < 0.1 && Math.abs(me.vx) < 0.5
      ? { stick, press: ['a'] }
      : { stick };
  }),
  kitIntruder<KranLogic>('feigling', 'Legt nur ganz unten ab', (game, slot) => {
    const me = game.crane(slot);
    if (!me?.load) return null;
    const low = spots(game, me.load)
      .filter(({ slack }) => slack > 0.1)
      .sort((a, b) => a.layer - b.layer || b.slack - a.slack)[0];
    const off = (low?.x ?? 0) - me.x;
    const stick = { x: Math.max(-1, Math.min(1, off * 1.2)), y: 0 };
    return Math.abs(off - me.sway) < 0.1 && Math.abs(me.vx) < 0.5
      ? { stick, press: ['a'] }
      : { stick };
  }),
];
