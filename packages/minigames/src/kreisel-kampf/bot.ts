/**
 * Bot für Kreisel-Kampf: kurbelt bis nahe an den Strich, jagt danach den schwächsten Kreisel in
 * Reichweite und weicht stärkeren aus. Schwächere kurbeln ungenauer und jagen irgendwen.
 */
import {
  BotThumb,
  distance,
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  noisyStick,
  stickTo,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { KREISEL_RULES as R, KreiselLogic } from './logic.ts';

const STILL: BotAction = { stick: { x: 0, y: 0 } };

export class KreiselBot extends KitBot<KreiselLogic> {
  private readonly thumb = new BotThumb(this.profile, this.rng);
  private round = 0;
  private goal = 1;

  act(game: KreiselLogic): BotAction | null {
    const me = game.top(this.slot);
    if (!me) return null;
    const { profile, rng } = this;
    if (this.round !== game.round) {
      this.round = game.round;
      const doubt = 1 - profile.judgement;
      this.goal = 0.98 - doubt * 0.2 + gaussian(rng) * (0.03 + doubt * 0.3);
      this.decisions++;
    }
    if (game.phase === 'aufziehen') {
      return me.wound < this.goal ? this.thumb.crank(2.1 - profile.reactionMs / 1100) : STILL;
    }
    if (game.phase === 'pause' || me.out) return STILL;
    if (!this.looks()) return null;
    if (rng.next() < profile.lapse * 3) return STILL;
    const rivals = game.tops.filter((top) => top !== me && !top.out);
    const wise = rng.next() < profile.judgement;
    const worth = (top: (typeof rivals)[number]) => top.spin * 3 + distance(top, me) * 0.4;
    const prey = wise
      ? rivals.sort((a, b) => worth(a) - worth(b))[0]
      : rivals[Math.floor(rng.next() * rivals.length)];
    if (!prey) return STILL;
    this.decisions++;
    // Dorthin, wo der andere gleich ist.
    const lead = wise ? 0.25 : 0;
    const to = { x: prey.x + prey.vx * lead, z: prey.z + prey.vz * lead };
    if (wise && prey.spin > me.spin * 1.5) {
      return { stick: noisyStick(Math.atan2(me.z - to.z, me.x - to.x), profile, rng) };
    }
    return { stick: stickTo(me, to, profile, rng, 0) };
  }
}

/** Kreisel-Kampf für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const KREISEL_BOT_ADAPTER = kitBotAdapter(KreiselLogic, KreiselBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.move(slot, action.stick.x, action.stick.y);
  },
});

/** Störer: überdreht jedes Mal ganz; kurbelt auch im Kampf stur weiter; bleibt nur in der Mitte. */
const crankHard = (time: number): BotAction => {
  const angle = time * 3 * Math.PI * 2;
  return { stick: { x: Math.sin(angle), y: Math.cos(angle) } };
};
export const KREISEL_INTRUDERS = [
  kitIntruder<KreiselLogic>('ueberdreher', 'Überdreht immer', (game, _slot, normal) =>
    game.phase === 'aufziehen' ? crankHard(game.clock.time) : normal.act(game),
  ),
  kitIntruder<KreiselLogic>('stur', 'Kurbelt auch im Kampf', (game) => crankHard(game.clock.time)),
  kitIntruder<KreiselLogic>('mitte', 'Bleibt in der Mitte', (game, slot, normal) => {
    const me = game.top(slot);
    if (!me || game.phase !== 'kampf') return normal.act(game);
    return { stick: { x: -me.x / R.bowl, y: -me.z / R.bowl } };
  }),
];
