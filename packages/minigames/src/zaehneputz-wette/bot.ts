/**
 * Bot für Zähneputz-Wette: sucht sich den lohnendsten Zahn (viel Schmutz, kurzer Weg, keine andere
 * Bürste) oder ein Monster und rubbelt dort hin und her. Schwächere wählen und zielen schlechter.
 */
import {
  distance,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  stickTo,
  type BotAction,
  type Point,
} from '@chaos-party/minigame-kit';
import { GEBISS_RULES as R, GebissLogic, type Brush } from './logic.ts';

export class GebissBot extends KitBot<GebissLogic> {
  private goal: number | null = null;
  private side = 1;

  act(game: GebissLogic): BotAction | null {
    const me = game.brush(this.slot);
    if (!me || !this.looks()) return null;
    const { profile, rng } = this;
    const now = game.clock.time;
    const prey = game.seated().find((monster) => {
      // Jeder Sitzplatz eines Monsters ist ein neues Ding zum Bemerken.
      const key = monster.id + Math.round(monster.landAt * 10) * 10;
      this.senses.see(key, monster.landAt);
      const seat = game.teeth[monster.tooth];
      return seat && this.senses.noticed(key, now, true) && distance(seat, me) < 4;
    });
    const seat = prey ? game.teeth[prey.tooth] : undefined;
    if (seat) return { stick: stickTo(me, seat, profile, rng, 0) };
    const current = game.teeth[this.goal ?? -1];
    if (!current || current.dirt < 0.05) this.choose(game, me);
    const tooth = game.teeth[this.goal ?? -1];
    if (!tooth) return { stick: { x: 0, y: 0 } };
    if (distance(tooth, me) > 0.6) return { stick: stickTo(me, tooth, profile, rng, 0) };
    // Rubbeln: quer über den Zahn und zurück.
    this.side = -this.side;
    return { stick: stickTo(me, { x: tooth.x + this.side * 2, z: tooth.z }, profile, rng, 0) };
  }

  private choose(game: GebissLogic, me: Brush): void {
    const { profile, rng } = this;
    const crowd = (at: Point) =>
      game.brushes.some((brush) => brush !== me && distance(brush, at) < R.reach);
    const worth = game.teeth
      .filter(({ dirt }) => dirt > 0.1)
      .map((tooth) => {
        const time = distance(tooth, me) / R.speed + tooth.dirt / (R.speed * R.scrubPerM);
        const gain = tooth.dirt * R.dirtPoints + R.shinePoints;
        return { id: tooth.id, rate: (gain / (time + 0.2)) * (crowd(tooth) ? 0.4 : 1) };
      })
      .sort((a, b) => b.rate - a.rate);
    const pick = rng.next() < profile.judgement ? 0 : Math.floor(rng.next() * worth.length);
    this.goal = worth[pick]?.id ?? null;
    this.decisions++;
  }
}

/** Zähneputz-Wette für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const GEBISS_BOT_ADAPTER = kitBotAdapter(GebissLogic, GebissBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
  },
});

/** Störer: fährt nur in großen Bögen über alle Zähne, oder jagt nur Monster. */
export const GEBISS_INTRUDERS = [
  kitIntruder<GebissLogic>('runden', 'Fährt nur Runden', (game) => {
    const angle = game.clock.time * 1.6;
    return { stick: { x: Math.sin(angle), y: Math.cos(angle) * 0.5 } };
  }),
  kitIntruder<GebissLogic>('jaeger', 'Jagt nur Monster', (game, slot) => {
    const me = game.brush(slot);
    const seat = game.teeth[game.seated()[0]?.tooth ?? -1];
    if (!me || !seat) return { stick: { x: 0, y: 0 } };
    const gap = Math.max(0.1, distance(me, seat));
    return { stick: { x: (seat.x - me.x) / gap, y: (seat.z - me.z) / gap } };
  }),
];
