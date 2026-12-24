/**
 * Bot für Seifenblasen-Platzer: steuert die lohnendste eigene (oder goldene) Blase an, hält etwas
 * vor und piekst, sobald er sie im Ring glaubt. Zielrauschen und Aussetzer lassen ihn daneben-
 * oder in fremde Blasen stechen; `awareness` prüft vor dem Stich, ob eine fremde davor liegt.
 */
import {
  KitBot,
  gaussian,
  kitBotAdapter,
  kitIntruder,
  stickTo,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { BLASEN_RULES as R, BlasenLogic, type Aimer, type Bubble } from './logic.ts';

export class BlasenBot extends KitBot<BlasenLogic> {
  private target: number | null = null;
  /** Greifen dauert: erst ab hier piekst der Bot das neue Ziel. */
  private pokeAt = 0;

  act(game: BlasenLogic): BotAction | null {
    const me = game.aimer(this.slot);
    const now = game.clock.time;
    if (!me || game.isTrapped(me)) return null;
    if (this.calls4()) return null;
    let goal = game.bubbles.find((bubble) => bubble.id === this.target);
    if (!goal || goal.y > R.topY - 0.3) {
      goal = this.choose(game, me, now);
      this.target = goal?.id ?? null;
      this.pokeAt = now + (this.profile.reactionMs / 1000) * 0.7;
      this.decisions++;
    }
    if (!goal) return { stick: { x: 0, y: 0 } };
    const gap = Math.hypot(goal.x - me.x, goal.y - me.y);
    const wobble = gaussian(this.rng) * this.profile.aimNoise * 1.6;
    const lead = goal.rise * 0.12 * this.profile.awareness;
    const stick = stickTo(
      { x: me.x, z: me.y },
      { x: goal.x + wobble, z: goal.y + lead },
      this.profile,
      this.rng,
      0.1,
    );
    // Nah dran sachte steuern, sonst schießt der Ring übers Ziel hinaus.
    const ease = Math.min(1, gap / 0.9);
    const soft = { x: stick.x * ease, y: stick.y * ease };
    if (now < this.pokeAt || now < me.readyAt || gap + wobble > goal.radius) return { stick: soft };
    const blocked = game.bubbleAt(me.x, me.y) !== goal;
    if (blocked && this.rng.next() < this.profile.awareness) return { stick: soft };
    if (this.rng.next() < this.profile.lapse) return { stick: soft };
    return { stick: soft, press: ['a'] };
  }

  /** Alle vier Schritte steuern reicht. */
  private step = 0;
  private calls4(): boolean {
    return this.step++ % 4 !== 0;
  }

  private choose(game: BlasenLogic, me: Aimer, now: number): Bubble | undefined {
    const rated = game.bubbles
      .filter((bubble) => {
        this.senses.see(bubble.id, bubble.bornAt);
        const mine = bubble.owner === null || bubble.owner === this.slot;
        return mine && bubble.y < R.topY - 1.2 && this.senses.noticed(bubble.id, now);
      })
      .map((bubble) => {
        const reach = Math.hypot(bubble.x - me.x, bubble.y - me.y) / R.aimSpeed;
        const margin = (R.topY - bubble.y) / bubble.rise - reach;
        return { bubble, worth: margin < 0.3 ? 0 : bubble.points / (reach + 0.7) };
      })
      .sort((a, b) => b.worth - a.worth);
    const good = this.rng.next() < this.profile.judgement;
    return rated[good ? 0 : Math.floor(this.rng.next() * rated.length)]?.bubble;
  }
}

/** Seifenblasen-Platzer für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const BLASEN_BOT_ADAPTER = kitBotAdapter(BlasenLogic, BlasenBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('a')) game.poke(slot);
  },
});

/** Störer: piekst jede fremde Blase weg, an der er vorbeikommt. */
export const BLASEN_INTRUDERS = [
  kitIntruder<BlasenLogic>('spielverderber', 'Spielverderber', (game, slot, normal) => {
    const action = normal.act(game);
    const me = game.aimer(slot);
    const under = me && game.bubbleAt(me.x, me.y);
    return under && under.owner !== slot ? { ...action, press: ['a'] } : action;
  }),
];
