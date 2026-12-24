/**
 * Bot für den Tablett-Kellner: holt ein Tablett, sucht den nächsten winkenden Tisch und führt den
 * Stick so weich, wie er kann. Rutschen die Gläser, bremst er und rückt sie zurecht.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  noisyStick,
  type BotAction,
  type Point,
} from '@chaos-party/minigame-kit';
import {
  countGlasses,
  KELLNER_RULES as R,
  KellnerLogic,
  trayRoom,
  type GuestTable,
  type Waiter,
} from './logic.ts';

const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

/** Umweg um den Tresen und Tische, die im Weg stehen. */
export function wayAround(me: Point, goal: Point): Point {
  const length = far(me, goal);
  const [ux, uz] = [(goal.x - me.x) / length, (goal.z - me.z) / length];
  for (const block of [
    { ...R.counter, r: R.counterR },
    ...R.tables.map((t) => ({ ...t, r: R.tableR })),
  ]) {
    const [dx, dz] = [block.x - me.x, block.z - me.z];
    const along = dx * ux + dz * uz;
    if (along <= 0 || along >= length || far(block, goal) < 0.1) continue;
    const side = dx * uz - dz * ux;
    const need = block.r + R.body + 0.25;
    if (Math.abs(side) >= need) continue;
    const way = side >= 0 ? -1 : 1;
    return { x: block.x + uz * way * need * 1.15, z: block.z - ux * way * need * 1.15 };
  }
  return goal;
}

export class KellnerBot extends KitBot<KellnerLogic> {
  private stick = { x: 0, y: 0 };
  private want = { x: 0, y: 0 };
  private resting = false;
  private target: GuestTable | null = null;

  act(game: KellnerLogic): BotAction | null {
    const me = game.waiter(this.slot);
    if (!me) return null;
    const { profile } = this;
    if (this.looks()) {
      this.want = this.plan(game, me);
      this.decisions++;
    }
    // Wie weich der Daumen ist, hängt am Können; ohne Gläser darf es ruckeln.
    const soft = countGlasses(me) > 0 ? 0.026 + profile.aimNoise * 0.12 : 1;
    const [dx, dy] = [this.want.x - this.stick.x, this.want.y - this.stick.y];
    const part = Math.min(1, soft / Math.max(1e-6, Math.hypot(dx, dy)));
    this.stick = { x: this.stick.x + dx * part, y: this.stick.y + dy * part };
    return { stick: { ...this.stick } };
  }

  private plan(game: KellnerLogic, me: Waiter): { x: number; y: number } {
    const { profile, rng } = this;
    const loaded = countGlasses(me) > 0;
    const room = trayRoom(me);
    if (this.resting) this.resting = room < 0.45;
    else if (loaded && room < 0.12) this.resting = rng.next() < profile.awareness * 0.8;
    if (this.resting) return { x: 0, y: 0 };
    const goal = loaded ? this.table(game, me) : R.counter;
    const way = wayAround(me, goal);
    const stick = noisyStick(Math.atan2(way.z - me.z, way.x - me.x), profile, rng);
    const crowd = game.waiters.some((who) => who !== me && far(who, me) < 1.9);
    const pace = loaded && crowd && rng.next() < profile.awareness ? 0.6 : 1;
    return { x: stick.x * pace, y: stick.y * pace };
  }

  /** Bleibt bei seinem Tisch, bis der nicht mehr winkt oder ein Rivale klar schneller ist. */
  private table(game: KellnerLogic, me: Waiter): Point {
    const { profile, rng } = this;
    const beaten = (table: Point) =>
      game.waiters.some(
        (who) => who !== me && countGlasses(who) > 0 && far(who, table) + 0.8 < far(me, table),
      );
    const kept = this.target;
    if (kept?.waving && !(beaten(kept) && rng.next() < profile.judgement * 0.5)) return kept;
    const rated = game.tables
      .filter(({ waving }) => waving)
      .map((table) => {
        const guess = gaussian(rng) * (1 - profile.judgement) * 3;
        return {
          table,
          cost: far(me, table) + (beaten(table) ? 5 * profile.judgement : 0) + guess,
        };
      })
      .sort((a, b) => a.cost - b.cost);
    this.target = rated[0]?.table ?? null;
    return this.target ?? { x: me.x * 0.5, z: me.z * 0.5 + 1.6 };
  }
}

/** Tablett-Kellner für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const KELLNER_BOT_ADAPTER = kitBotAdapter(KellnerLogic, KellnerBot, {
  apply: (game, slot, { stick }) => {
    if (stick) game.setStick(slot, stick.x, stick.y);
  },
});

export const KELLNER_INTRUDERS = [
  kitIntruder<KellnerLogic>('vollgas', 'Rennt immer mit vollem Stick', (game, slot, normal) => {
    const stick = normal.act(game)?.stick;
    const length = stick ? Math.hypot(stick.x, stick.y) : 0;
    const me = game.waiter(slot);
    if (!stick || !me || length < 0.05) return null;
    return { stick: { x: Math.sign(stick.x) * 0.7, y: Math.sign(stick.y) * 0.7 } };
  }),
  kitIntruder<KellnerLogic>(
    'schleicher',
    'Schleicht nur mit halbem Stick',
    (game, _slot, normal) => {
      const stick = normal.act(game)?.stick;
      return stick ? { stick: { x: stick.x * 0.5, y: stick.y * 0.5 } } : null;
    },
  ),
];
