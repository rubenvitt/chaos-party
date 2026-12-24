/**
 * Bot für Seerosen-Paare: sieht jede aufgehende Rose, merkt sich aber nur einen Teil. Kennt er den
 * Partner einer offenen Rose (auch einer fremden), läuft er hin, sonst deckt er in der Nähe etwas
 * Neues auf. Ob er dem Frosch hinterherschaut, hängt von seiner Aufmerksamkeit ab.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  recallChance,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { ROSEN_RULES as R, RosenLogic, type Frogger, type Rose } from './logic.ts';

const STILL = { x: 0, y: 0 };
const steps = (me: Frogger, rose: Rose) =>
  Math.abs(me.col - rose.col) + Math.abs(me.row - rose.row);

export class RosenBot extends KitBot<RosenLogic> {
  /** Was er wo vermutet: Feld → Art. */
  private readonly known = new Map<number, number>();
  private readonly open = new Set<number>();
  private readonly growing = new Set<number>();
  private swapAt = -1;
  private goal: number | null = null;
  private thinkAt = 0;

  act(game: RosenLogic): BotAction | null {
    this.watch(game);
    const me = game.frogger(this.slot);
    const now = game.clock.time;
    if (!me || now < this.thinkAt) return null;
    // Im Sprung lässt er los, sonst hüpft er gleich weiter.
    if (now < me.landAt) return { stick: STILL };
    // Erst aufdecken, was unter ihm liegt.
    const here = game.roseAt(me.col, me.row);
    if (!me.opened && here && this.goal === field(here)) return { stick: STILL };
    if (this.goal === field(here) || this.goal === null) {
      const pause = this.profile.reactionMs * 0.9 + gaussian(this.rng) * this.profile.timingSdMs;
      this.goal = this.choose(game, me);
      this.thinkAt = now + Math.max(60, pause) / 1000;
      this.decisions++;
      return { stick: STILL };
    }
    const target = game.roses.find((rose) => field(rose) === this.goal);
    if (!target || game.isOpen(target)) {
      this.goal = null;
      return { stick: STILL };
    }
    return { stick: this.toward(game, me, target) };
  }

  /** Einen Schritt zum Ziel, um besetzte Blätter herum. */
  private toward(game: RosenLogic, me: Frogger, target: Rose): { x: number; y: number } {
    const [dc, dr] = [Math.sign(target.col - me.col), Math.sign(target.row - me.row)];
    const blocked = (col: number, row: number) =>
      game.froggers.some((other) => other !== me && other.col === col && other.row === row);
    const wide = Math.abs(target.col - me.col) >= Math.abs(target.row - me.row);
    if (blocked(target.col, target.row) && steps(me, target) === 1) this.goal = null;
    if (dc !== 0 && (wide || dr === 0) && !blocked(me.col + dc, me.row)) return { x: dc, y: 0 };
    if (dr !== 0 && !blocked(me.col, me.row + dr)) return { x: 0, y: dr };
    return dc !== 0 ? { x: dc, y: 0 } : { x: this.rng.next() < 0.5 ? 1 : -1, y: 0 };
  }

  private watch(game: RosenLogic): void {
    const { profile, rng } = this;
    const now = game.clock.time;
    for (const rose of game.roses) {
      const at = field(rose);
      if (now < rose.growUntil) {
        // Dort wächst etwas Neues, das alte Wissen gilt nicht mehr.
        if (!this.growing.has(rose.id)) this.known.delete(at);
        this.growing.add(rose.id);
      } else this.growing.delete(rose.id);
      if (!game.isOpen(rose)) this.open.delete(rose.id);
      else if (!this.open.has(rose.id)) {
        this.open.add(rose.id);
        const chance = recallChance(profile, 3 + this.known.size * 0.35);
        if (rng.next() < chance) this.known.set(at, rose.kind);
      }
    }
    const { swap } = game;
    if (!swap || swap.at === this.swapAt) return;
    this.swapAt = swap.at;
    if (rng.next() > profile.awareness) return;
    const [a, b] = [field(swap.a), field(swap.b)];
    const [wasA, wasB] = [this.known.get(a), this.known.get(b)];
    this.set(a, wasB);
    this.set(b, wasA);
  }

  private set(at: number, kind: number | undefined): void {
    if (kind === undefined) this.known.delete(at);
    else this.known.set(at, kind);
  }

  private choose(game: RosenLogic, me: Frogger): number | null {
    const { profile, rng } = this;
    const now = game.clock.time;
    const closed = game.roses.filter((rose) => {
      const taken = game.froggers.some((f) => f !== me && f.col === rose.col && f.row === rose.row);
      return !game.isOpen(rose) && now >= rose.growUntil && !taken;
    });
    const near = (list: readonly Rose[]) => [...list].sort((a, b) => steps(me, a) - steps(me, b));
    const partner = (kind: number) => closed.filter((rose) => this.known.get(field(rose)) === kind);
    const open = game.roses.filter((rose) => game.isOpen(rose) && rose.closeAt === 0);
    const best = near(open.flatMap((rose) => partner(rose.kind)))[0];
    if (best) return field(best);
    // Kennt er schon ein ganzes Paar, holt er es.
    const pairs = closed.filter((rose) => {
      const kind = this.known.get(field(rose));
      return kind !== undefined && partner(kind).length > 1;
    });
    const pair = near(pairs)[0];
    if (pair && me.first === null) return field(pair);
    const fresh = closed.filter((rose) => !this.known.has(field(rose)));
    const pool = near(
      fresh.length > 0 && rng.next() < 0.4 + profile.judgement / 2 ? fresh : closed,
    );
    const pick = pool[Math.floor(rng.next() * Math.min(3, pool.length))];
    return pick ? field(pick) : null;
  }
}

function field(rose: Rose | undefined): number {
  return rose ? rose.row * R.cols + rose.col : -1;
}

/** Seerosen-Paare für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const ROSEN_BOT_ADAPTER = kitBotAdapter(RosenLogic, RosenBot, {
  apply: (game, slot, { stick }) => {
    if (stick) game.setStick(slot, stick.x, stick.y);
  },
});

export const ROSEN_INTRUDERS = [
  kitIntruder<RosenLogic>('runde', 'Deckt der Reihe nach alles auf', (game, slot) => {
    const me = game.frogger(slot);
    if (!me?.opened) return { stick: STILL };
    // Schlangenlinie über den ganzen Teich, am Ende von vorn.
    const right = me.row % 2 === 0;
    const edge = right ? me.col === R.cols - 1 : me.col === 0;
    if (!edge) return { stick: { x: right ? 1 : -1, y: 0 } };
    return { stick: { x: 0, y: me.row === R.rows - 1 ? -1 : 1 } };
  }),
];
