/**
 * Bot für Schneeball-Fort: formt bis zu einer Wunschgröße, zielt auf ein Fort und wirft. Kommt ein
 * Ball auf ihn zu, den er bemerkt, bricht er ab und läuft quer zur Flugbahn weg.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { FORT_RULES as R, FortLogic, type Fort, type Snowball } from './logic.ts';

/** Trifft der Ball `me`, wenn `me` stehen bleibt? Zeit bis dahin (s), sonst `null`. */
function arrival(game: FortLogic, ball: Snowball, me: Fort): number | null {
  const [dx, dz] = [me.x - ball.x, me.z - ball.z];
  const speed = Math.hypot(ball.vx, ball.vz);
  const along = (dx * ball.vx + dz * ball.vz) / speed;
  const aside = Math.abs(dx * ball.vz - dz * ball.vx) / speed;
  const blocked = me.wall > 0 && ball.size < R.heavy && !ball.past.has(me.slot);
  if (along <= 0 || blocked || aside > game.radiusFor(ball.size) + R.body + 0.1) return null;
  return along / speed;
}

export class FortBot extends KitBot<FortLogic> {
  private target: Fort | null = null;
  private wish = 0.8;
  private slip = 0;
  private nextAt = 0.3;

  act(game: FortLogic): BotAction | null {
    const me = game.fort(this.slot);
    const now = game.clock.time;
    const { profile, rng } = this;
    if (!me || game.isBuried(me)) return null;
    const danger = this.danger(game, me, now);
    if (danger) {
      // Quer zur Flugbahn weg, zur Seite mit mehr Platz.
      const side = Math.sign((me.x - danger.x) * danger.vz - (me.z - danger.z) * danger.vx) || 1;
      const speed = Math.hypot(danger.vx, danger.vz);
      const stick = { x: (side * danger.vz) / speed, y: (-side * danger.vx) / speed };
      return { stick, release: ['b'] };
    }
    if (now < this.nextAt || now < me.readyAt) return null;
    if (!this.target) {
      this.target = this.choose(game, me);
      this.wish = Math.max(0.3, Math.min(1, 0.74 + gaussian(rng) * 0.22));
      this.slip = gaussian(rng) * profile.aimNoise * 0.55;
      this.decisions++;
    }
    const { target } = this;
    if (!target) return null;
    const size = game.size(me);
    const flight = Math.hypot(target.x - me.x, target.z - me.z) / game.speedFor(size);
    // Wer stehen bleibt, wird direkt anvisiert; Laufende mit etwas Vorhalt.
    const lead = target.formingSince === null ? Math.min(0.35, flight) * profile.awareness : 0;
    const dx = target.x + target.stickX * R.walk * lead - me.x;
    const dz = target.z + target.stickY * R.walk * lead - me.z;
    const angle = Math.atan2(dx, dz) + this.slip;
    const stick = { x: Math.sin(angle), y: Math.cos(angle) };
    if (size < this.wish) return me.formingSince === null ? { stick, hold: ['b'] } : { stick };
    if (rng.next() < profile.lapse) return { stick };
    this.target = null;
    this.nextAt = now + profile.reactionMs / 1600;
    return { stick, press: ['a'], release: ['b'] };
  }

  private danger(game: FortLogic, me: Fort, now: number): Snowball | null {
    if (now < me.safeUntil) return null;
    for (const ball of game.balls) {
      if (ball.slot === this.slot) continue;
      this.senses.see(ball.id, now);
      const inS = arrival(game, ball, me);
      if (inS !== null && inS < 0.75 && this.senses.noticed(ball.id, now, true)) return ball;
    }
    return null;
  }

  private choose(game: FortLogic, me: Fort): Fort | null {
    const others = game.forts.filter((fort) => fort !== me);
    const leader = [...others].sort(
      (a, b) => game.board.get(b.slot) - game.board.get(a.slot) || a.wall - b.wall,
    )[0];
    if (this.rng.next() < (this.profile.mischief ?? 0)) return leader ?? null;
    // Eine offene Mauer lockt.
    const open = [...others].sort((a, b) => a.wall - b.wall)[0];
    if (this.rng.next() < this.profile.judgement * 0.4) return open ?? null;
    return others.length > 0 ? this.rng.pick(others) : null;
  }
}

/** Schneeball-Fort für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const FORT_BOT_ADAPTER = kitBotAdapter(FortLogic, FortBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('b') || action.hold?.includes('b')) game.form(slot);
    if (action.press?.includes('a')) game.throwBall(slot);
    if (action.press?.includes('b') || action.release?.includes('b')) game.stopForming(slot);
  },
});

/** Wirft immer Bälle derselben Größe geradewegs auf das nächste Fort und weicht nie aus. */
const fixed = (id: string, label: string, size: number) =>
  kitIntruder<FortLogic>(id, label, (game, slot) => {
    const me = game.fort(slot);
    const [target] = game.forts
      .filter((fort) => fort !== me)
      .sort((a, b) => a.wall - b.wall || a.slot - b.slot);
    if (!me || !target) return null;
    const angle = Math.atan2(target.x - me.x, target.z - me.z);
    const stick = { x: Math.sin(angle), y: Math.cos(angle) };
    if (game.size(me) >= size) return { stick, press: ['a'], release: ['b'] };
    return me.formingSince === null ? { stick, hold: ['b'] } : { stick };
  });
export const FORT_INTRUDERS = [
  fixed('klein', 'Wirft lauter kleine Bälle', 0.25),
  fixed('gross', 'Wirft nur Riesenbälle, weicht nie aus', 1),
];
