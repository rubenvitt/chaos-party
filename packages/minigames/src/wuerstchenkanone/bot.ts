/**
 * Bot für die Würstchenkanone: spielt alle Neigungen im Kopf durch und nimmt die, die am meisten
 * bringt: möglichst weit unten treffen, solange die Bahn dorthin frei ist.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { flyShot, KANONE_RULES as R, KanoneLogic, launchShot, type Lane } from './logic.ts';

/** Getroffene Kiste bei dieser Neigung (−1 = daneben). */
export function crateAt(lane: Lane, deg: number): number {
  const shot = launchShot(deg);
  for (let step = 0; step < 80; step++) {
    const end = flyShot(shot, lane, 1 / 30);
    if (end) return end.type === 'crate' ? end.index : -1;
  }
  return -1;
}

export class KanoneBot extends KitBot<KanoneLogic> {
  private goal: number | null = null;
  private fireAt = 0;
  private seenD = 0;
  private step = 0;

  act(game: KanoneLogic): BotAction | null {
    const me = game.lane(this.slot);
    if (!me || this.step++ % 2 !== 0) return null;
    const { profile, rng } = this;
    const now = game.clock.time;
    if (me.buildAt > 0) {
      this.goal = null;
      return { stick: { x: 0, y: 0 } };
    }
    if (this.goal === null) {
      const best = this.choose(me);
      if (best === null) return { stick: { x: 0, y: 0 } };
      const goal = best + gaussian(rng) * profile.aimNoise * 9;
      this.goal = Math.max(R.minDeg, Math.min(R.maxDeg, goal));
      // Neuer Turm: erst hinschauen, danach nur noch nachstellen.
      const share = me.towerD === this.seenD ? 0.4 : 1.4;
      this.seenD = me.towerD;
      this.fireAt = now + (profile.reactionMs / 1000) * share;
      this.decisions++;
    }
    const gap = this.goal - me.deg;
    const y = Math.abs(gap) < 0.6 ? 0 : Math.max(-1, Math.min(1, gap / 12));
    if (Math.abs(gap) > 1.8 || now < this.fireAt || now < me.readyAt) return { stick: { x: 0, y } };
    this.goal = null;
    return { stick: { x: 0, y: 0 }, press: ['a'] };
  }

  private choose(me: Lane): number | null {
    const { profile, rng } = this;
    const options = [];
    for (let deg: number = R.minDeg; deg <= R.maxDeg; deg += 2) {
      const crate = crateAt(me, deg);
      if (crate < 0) continue;
      const wobble = me.wobble + (me.crates - 1 - crate) * R.wobble;
      const gain = wobble >= 1 ? me.crates : 1 + (wobble - me.wobble) * 2;
      options.push({ deg, worth: gain - Math.abs(deg - me.deg) * 0.02 });
    }
    // Alles versperrt? Dann hilft nur Glück.
    if (options.length === 0) return 20 + rng.next() * 40;
    options.sort((a, b) => b.worth - a.worth);
    return (
      (rng.next() < profile.judgement ? options[0] : rng.pick(options.slice(0, 8)))?.deg ?? null
    );
  }
}

/** Würstchenkanone für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const KANONE_BOT_ADAPTER = kitBotAdapter(KanoneLogic, KanoneBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.y);
    if (action.press?.includes('a')) game.fire(slot);
  },
});

/** Stellt das Rohr einmal ein und schießt nur noch. */
const fixed = (id: string, label: string, deg: number) =>
  kitIntruder<KanoneLogic>(id, label, (game, slot) => {
    const gap = deg - (game.lane(slot)?.deg ?? deg);
    if (Math.abs(gap) > 1.5) return { stick: { x: 0, y: Math.sign(gap) } };
    return { stick: { x: 0, y: 0 }, press: ['a'] };
  });
export const KANONE_INTRUDERS = [
  fixed('flach', 'Schießt immer flach', 22),
  fixed('steil', 'Schießt immer im Bogen', 50),
];
