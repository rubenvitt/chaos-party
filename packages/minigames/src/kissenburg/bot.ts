/**
 * Bot für Kissenburg: sucht sich ein Ziel (gern eines nah an der Kante), holt aus, zielt mit
 * Lenkungsrauschen und wirft, wenn genug Schwung da ist. Sieht er ein Kissen kommen, tritt er zur
 * Seite. In der Federwolke zielt er viel schlechter – wie ein Mensch, der nichts sieht.
 */
import {
  KitBot,
  distance,
  kitBotAdapter,
  kitIntruder,
  noisyStick,
  stickTo,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { KISSEN_RULES as R, KissenLogic, type Sleeper } from './logic.ts';

export class KissenBot extends KitBot<KissenLogic> {
  private power = 1;

  act(game: KissenLogic): BotAction | null {
    const me = game.sleeper(this.slot);
    const now = game.clock.time;
    if (!me || game.phase !== 'fight' || !game.inBed(me) || !this.looks()) return null;
    this.decisions++;
    const { bed } = game;
    if (bed.kind !== 'rect') return null;
    const edge = Math.max(Math.abs(me.x) / bed.halfX, Math.abs(me.z) / bed.halfZ);
    const wary = this.rng.next() < this.profile.awareness;
    if (wary && edge > 0.78) return { stick: stickTo(me, { x: 0, z: 0 }, this.profile, this.rng) };
    const target = this.target(game, me);
    if (!target) return { stick: stickTo(me, { x: 0, z: 0 }, this.profile, this.rng, 0.5) };
    const dodge = wary && this.dodge(game, me);
    if (dodge && me.chargeAt === null) return { stick: dodge };
    const gap = distance(me, target);
    const lead = this.rng.next() < this.profile.judgement ? 0.22 : 0;
    const to = { x: target.x + target.vx * lead, z: target.z + target.vz * lead };
    if (me.chargeAt === null) {
      if (gap > 5.5 || this.rng.next() < this.profile.lapse) {
        return { stick: stickTo(me, target, this.profile, this.rng) };
      }
      const patient = this.rng.next() < this.profile.judgement;
      this.power = patient ? 0.85 : 0.2 + this.rng.next() * 0.5;
      return { stick: stickTo(me, to, this.profile, this.rng, 0), hold: ['a'] };
    }
    const blind = now < me.featherUntil ? 4 : 1.6;
    const shaky = { ...this.profile, aimNoise: this.profile.aimNoise * blind };
    const stick = noisyStick(Math.atan2(to.z - me.z, to.x - me.x), shaky, this.rng);
    return game.charge(me) >= this.power ? { stick, release: ['a'] } : { stick };
  }

  /** Nah und nah an der Kante ist verlockend; schlechtes Urteil nimmt irgendwen. */
  private target(game: KissenLogic, me: Sleeper): Sleeper | undefined {
    const others = game.sleepers.filter((who) => who !== me && game.inBed(who));
    if (this.rng.next() > this.profile.judgement) {
      return others[Math.floor(this.rng.next() * others.length)];
    }
    const worth = (who: Sleeper) =>
      distance(me, who) - 2 * Math.max(Math.abs(who.x) / R.halfX, Math.abs(who.z) / R.halfZ);
    return others.sort((a, b) => worth(a) - worth(b))[0];
  }

  private dodge(game: KissenLogic, me: Sleeper): { x: number; y: number } | null {
    for (const { id, by, x, z, vx, vz } of game.pillows) {
      if (by === this.slot) continue;
      this.senses.see(id, game.clock.time - 0.15);
      const ahead = (me.x - x) * vx + (me.z - z) * vz;
      if (ahead <= 0 || !this.senses.noticed(id, game.clock.time, true)) continue;
      const side = Math.sign((me.x - x) * vz - (me.z - z) * vx) || 1;
      return noisyStick(Math.atan2(-side * vx, side * vz), this.profile, this.rng);
    }
    return null;
  }
}

/** Kissenburg für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const KISSEN_BOT_ADAPTER = kitBotAdapter(KissenLogic, KissenBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.hold?.includes('a')) game.windUp(slot);
    if (action.press?.includes('a')) {
      game.windUp(slot);
      game.throwPillow(slot);
    }
    if (action.release?.includes('a')) game.throwPillow(slot);
  },
});

/** Störer: steht in der Mitte und wirft nie. */
export const KISSEN_INTRUDERS = [
  kitIntruder<KissenLogic>('schlafmuetze', 'Schlafmütze (Mitte, wirft nie)', (game, slot) => {
    const me = game.sleeper(slot);
    if (!me) return null;
    const gap = Math.max(1, Math.hypot(me.x, me.z));
    return { stick: { x: -me.x / gap, y: -me.z / gap } };
  }),
];
