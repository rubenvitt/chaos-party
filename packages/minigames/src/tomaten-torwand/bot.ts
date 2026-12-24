/**
 * Bot für Tomaten-Torwand: beobachtet, welcher Mund zuckt, wandert mit der Marke dorthin und wirft
 * so, dass die Tomate in den offenen Mund fällt. Zu spät erkannt heißt: nächsten Mund suchen.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { MOUTHS, TORWAND_RULES as R, TorwandLogic, type Mouth, type Shooter } from './logic.ts';

export class TorwandBot extends KitBot<TorwandLogic> {
  private target: Mouth | null = null;
  private cycleAt = -1;
  private throwAt = 0;
  private flickAt = -1;
  /** Zuletzt beworfener Mund (Beginn seines Zuckens): nicht gleich noch einmal. */
  private doneAt = -1;
  /** Durchschaut der Bot diesmal eine Finte? */
  private sees = true;

  act(game: TorwandLogic): BotAction | null {
    const me = game.shooter(this.slot);
    const now = game.clock.time;
    if (!me || now < me.splatUntil) return null;
    if (this.target && (this.target.twitchAt !== this.cycleAt || game.isChewing(this.target))) {
      this.target = null;
    }
    if (!this.target) {
      if (!this.looks()) return { stick: { x: 0, y: 0 } };
      this.choose(game, me, now);
    }
    const { target } = this;
    if (!target) return { stick: { x: 0, y: 0 } };
    // Ein Schubs je Schritt, danach kurz abwarten, bis die Marke angekommen ist.
    if (now < this.flickAt + 0.2) {
      return now < this.flickAt + 0.04 ? null : { stick: { x: 0, y: 0 } };
    }
    const stick = this.towards(me, target.id);
    if (stick) {
      this.flickAt = now;
      return { stick };
    }
    if (now < this.throwAt || now < me.readyAt) return { stick: { x: 0, y: 0 } };
    this.target = null;
    this.doneAt = this.cycleAt;
    // Der Mund geht inzwischen wieder zu? Lieber nicht.
    const opens = game.opening(target, R.flightS) >= R.half;
    if (!opens && this.rng.next() < this.profile.awareness) return { stick: { x: 0, y: 0 } };
    this.decisions++;
    return { stick: { x: 0, y: 0 }, press: ['a'] };
  }

  private towards(me: Shooter, id: number): { x: number; y: number } | null {
    const cols = (id % R.cols) - (me.mouth % R.cols);
    if (cols !== 0) return { x: Math.sign(cols), y: 0 };
    const rows = Math.floor(id / R.cols) - Math.floor(me.mouth / R.cols);
    return rows === 0 ? null : { x: 0, y: Math.sign(rows) };
  }

  private choose(game: TorwandLogic, me: Shooter, now: number): void {
    const { profile, rng } = this;
    const steps = (id: number) =>
      Math.abs((id % R.cols) - (me.mouth % R.cols)) +
      Math.abs(Math.floor(id / R.cols) - Math.floor(me.mouth / R.cols));
    const cost = (mouth: Mouth) => steps(mouth.id) - (mouth.gold ? 3 : 0);
    this.sees = rng.next() < profile.awareness;
    const seen = game.mouths
      .filter((mouth) => {
        const since = now - mouth.twitchAt;
        const inTime = since + steps(mouth.id) * R.repeatS < R.twitchS + 0.2;
        const taken = game.flights.list.some((flight) => flight.mouth === mouth.id);
        if (mouth.twitchAt === this.doneAt) return false;
        return since >= 0 && inTime && !game.isChewing(mouth) && !(this.sees && taken);
      })
      .sort((a, b) => cost(a) - cost(b));
    const target = rng.next() < profile.judgement ? seen[0] : seen.length ? rng.pick(seen) : null;
    if (!target) return;
    this.target = target;
    this.cycleAt = target.twitchAt;
    // Ideal: mitten in der offenen Zeit eintreffen.
    const open = target.twitchAt + R.twitchS + R.openS + R.idealS;
    const slip = (gaussian(rng) * profile.timingSdMs * 1.6) / 1000;
    const start = now + (profile.reactionMs / 1000) * 0.6;
    this.throwAt = Math.max(start, open - R.flightS + slip);
  }
}

/** Tomaten-Torwand für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const TORWAND_BOT_ADAPTER = kitBotAdapter(TorwandLogic, TorwandBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('a')) game.throwTomato(slot);
  },
});

export const TORWAND_INTRUDERS = [
  kitIntruder<TorwandLogic>('sicher', 'Wirft erst auf offene Münder', (game, slot, normal) => {
    const action = normal.act(game);
    const mouth = game.mouths[game.shooter(slot)?.mouth ?? MOUTHS];
    if (!mouth || !action) return action;
    const press: 'a'[] = game.opening(mouth) > 0.9 ? ['a'] : [];
    return { ...action, press };
  }),
  kitIntruder<TorwandLogic>('steht', 'Bleibt bei einem Mund', (game, slot) => {
    const mouth = game.mouths[game.shooter(slot)?.mouth ?? MOUTHS];
    return mouth && game.opening(mouth, R.flightS) > 0.8 ? { press: ['a'] } : null;
  }),
];
