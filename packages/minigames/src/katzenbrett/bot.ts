/**
 * Bot für das Katzenbrett: hält gegen das Rutschen und neigt schon beim Blubbern ein wenig zur
 * Gegenseite, wenn er es bemerkt.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { KatzenLogic, type Cat } from './logic.ts';

type Button = 'a' | 'b';

/** Knöpfe von `now` auf `want` umstellen. */
function switchTo(cat: Cat, want: -1 | 0 | 1): BotAction | null {
  const now = { a: cat.left, b: cat.right };
  const goal = { a: want === -1, b: want === 1 };
  const all: Button[] = ['a', 'b'];
  const hold = all.filter((button) => goal[button] && !now[button]);
  const release = all.filter((button) => !goal[button] && now[button]);
  return hold.length + release.length > 0 ? { hold, release } : null;
}

export class KatzenBot extends KitBot<KatzenLogic> {
  private aware = new Map<number, boolean>();

  act(game: KatzenLogic): BotAction | null {
    const cat = game.cat(this.slot);
    if (!cat || !this.looks()) return null;
    if (cat.wetUntil > 0) return switchTo(cat, 0);
    const { profile, rng } = this;
    const { fish } = game;
    let seen = cat.at + cat.rate * 0.75 + cat.tilt * 0.3 + gaussian(rng) * profile.aimNoise * 0.45;
    if (fish && this.notices(fish.jumpsAt)) {
      const soon = fish.jumpsAt - game.clock.time;
      if (soon < 0.45) seen += fish.side * fish.lure * 0.22;
    }
    const want = seen > 0.16 ? -1 : seen < -0.16 ? 1 : 0;
    const action = switchTo(cat, want);
    if (action) this.decisions++;
    return action;
  }

  private notices(fish: number): boolean {
    const known = this.aware.get(fish) ?? this.rng.next() < this.profile.awareness;
    this.aware.set(fish, known);
    return known;
  }
}

/** Katzenbrett für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const KATZEN_BOT_ADAPTER = kitBotAdapter(KatzenLogic, KatzenBot, {
  apply: (game, slot, { hold, press, release }) => {
    for (const button of [...(hold ?? []), ...(press ?? [])]) game.press(slot, button, true);
    for (const button of [...(release ?? []), ...(press ?? [])]) game.press(slot, button, false);
  },
});

export const KATZEN_INTRUDERS = [
  kitIntruder<KatzenLogic>('beide', 'Hält beide Knöpfe', (game, slot) => {
    const cat = game.cat(slot);
    return cat && !(cat.left && cat.right) ? { hold: ['a', 'b'] } : null;
  }),
  kitIntruder<KatzenLogic>('schaukler', 'Neigt stur hin und her', (game, slot) => {
    const cat = game.cat(slot);
    return cat ? switchTo(cat, Math.floor(game.clock.time * 1.6) % 2 === 0 ? -1 : 1) : null;
  }),
];
