/**
 * Bot für Kirschbaum-Rütteln: rüttelt, wenn genug reif ist und die Schüssel gerade steht, und
 * streckt sie aus, sobald Kirschen auf seine Bahn zurollen. Loslassen muss er, bevor sie kippt;
 * wie früh, hängt an Reaktionszeit und Urteil.
 */
import { KitBot, kitBotAdapter, kitIntruder, type BotAction } from '@chaos-party/minigame-kit';
import { KIRSCH_RULES as R, KirschLogic, type Picker } from './logic.ts';

export class KirschBot extends KitBot<KirschLogic> {
  private want = 3;
  private limit = 0.6;

  act(game: KirschLogic): BotAction | null {
    const me = game.picker(this.slot);
    if (!me || !this.looks()) return null;
    const { profile, rng } = this;
    if (rng.next() < profile.lapse) return null;
    const incoming = this.incoming(game, me);
    if (me.reaching) {
      // Wer schlecht einschätzt, zieht die Schüssel erst zurück, wenn es schon schwappt.
      if (me.tilt < this.limit && incoming > 0) return null;
      this.limit = 0.62 + (1 - profile.judgement) * (rng.next() * 0.5);
      return { release: ['b'] };
    }
    if (incoming > 0 && me.tilt < 0.3) {
      this.decisions++;
      return { hold: ['b'] };
    }
    const late = game.clock.remainingS < 3;
    if (Math.floor(me.ripe) < (late ? 1 : this.want) || me.tilt > 0.25) return null;
    const good = rng.next() < profile.judgement;
    this.want = good ? 3 + Math.floor(rng.next() * 2) : 1 + Math.floor(rng.next() * 7);
    this.decisions++;
    return { press: ['a'] };
  }

  /** Kirschen, die gleich an der eigenen Schüssel ankommen (`awareness` sieht Fremde kommen). */
  private incoming(game: KirschLogic, me: Picker): number {
    const lead = 1.4 + this.profile.reactionMs / 400;
    return game.cherries.filter((cherry) => {
      if (cherry.z > R.bowlZ + lead || cherry.z < R.bowlZ) return false;
      const arrive = cherry.x + cherry.vx * 0.25;
      if (Math.abs(arrive - me.x) > R.wide + 0.1) return false;
      this.senses.see(cherry.id, game.clock.time - 0.3);
      return this.senses.noticed(cherry.id, game.clock.time, cherry.from !== this.slot);
    }).length;
  }
}

/** Kirschbaum-Rütteln für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const KIRSCH_BOT_ADAPTER = kitBotAdapter(KirschLogic, KirschBot, {
  apply: (game, slot, action) => {
    if (action.press?.includes('a')) game.shake(slot);
    if (action.hold?.includes('b')) game.setReaching(slot, true);
    if (action.release?.includes('b')) game.setReaching(slot, false);
  },
});

/** Störer: rüttelt nie und fängt nur, was andere herunterholen. */
export const KIRSCH_INTRUDERS = [
  kitIntruder<KirschLogic>('schnorrer', 'Schnorrer (rüttelt nie)', (game, _slot, normal) => {
    const action = normal.act(game);
    return action?.press ? null : action;
  }),
];
