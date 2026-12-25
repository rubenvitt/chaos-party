/**
 * Bot für „Leiter tragen“: Wer näher an der Lampe ist, geht voran um die Kisten herum, die andere
 * Person läuft hinterher. Unter der Lampe schieben beide die Mitte zurecht.
 */
import {
  distance,
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  rodPoint,
  stickTo,
  wayAround,
  type BotAction,
  type Point,
} from '@chaos-party/minigame-kit';
import { LADDER_RULES as R, LadderLogic, type Lamp } from './logic.ts';

export class LadderBot extends KitBot<LadderLogic> {
  private target: number | null = null;
  private rethinkAt = 0;
  private leads = false;
  /** Wo die Mitte zuletzt vorankam; hängt sie fest, geht es kurz woandershin. */
  private last = { x: 0, z: 0, at: 0 };
  private detour: { stick: { x: number; y: number }; until: number } | null = null;

  act(game: LadderLogic): BotAction | null {
    if (!this.looks()) return null;
    const { profile, rng } = this;
    const side = game.sideOf(this.slot);
    const { rod } = game.ladders[side];
    const now = game.clock.time;
    const me = rod[game.endOf(this.slot)];
    const them = rod[game.endOf(this.slot) === 'a' ? 'b' : 'a'];
    const middle = rodPoint(rod, 0.5);
    let lamp = game.lamps.find(({ id }) => id === this.target);
    if (!lamp || now >= this.rethinkAt) {
      lamp = this.choose(game, middle);
      if (lamp && lamp.id !== this.target) this.decisions++;
      this.target = lamp?.id ?? null;
      this.rethinkAt = now + 2;
      this.leads = !lamp || distance(me, lamp) <= distance(them, lamp);
    }
    if (!lamp) return { stick: { x: 0, y: 0 } };
    const near = distance(middle, lamp) < R.reach;
    if (near || distance(middle, this.last) > 0.35) this.last = { ...middle, at: now };
    if (now > this.last.at + 1.1) {
      // Beide weichen in dieselbe Richtung aus, weg von der anderen Leiter.
      const rival = rodPoint(game.ladders[side === 0 ? 1 : 0].rod, 0.5);
      const away = Math.atan2(middle.z - rival.z, middle.x - rival.x) + (rng.next() - 0.5) * 1.6;
      this.detour = { stick: { x: Math.cos(away), y: Math.sin(away) }, until: now + 0.7 };
      this.last.at = now;
      this.rethinkAt = 0;
    }
    if (this.detour && now < this.detour.until) return { stick: this.detour.stick };
    const alone = game.hands(side).length === 1;
    if (distance(middle, lamp) < R.reach * 0.6) return { stick: { x: 0, y: 0 } };
    if (distance(middle, lamp) < 1.5) {
      // Feinarbeit: Beide schieben die Mitte in dieselbe Richtung.
      return { stick: stickTo(middle, lamp, profile, rng, 0.2) };
    }
    if (this.leads || alone) {
      const past = this.past(lamp, me);
      return { stick: stickTo(me, wayAround(me, past, R.crates, R.radius + 0.12), profile, rng) };
    }
    return { stick: stickTo(me, them, profile, rng) };
  }

  /** Die Spitze läuft eine halbe Leiter über die Lampe hinaus, damit die Mitte darunter steht. */
  private past(lamp: Lamp, me: Point): Point {
    const far = distance(lamp, me) || 1;
    const more = R.length * 0.35;
    const at = {
      x: lamp.x + ((lamp.x - me.x) / far) * more,
      z: lamp.z + ((lamp.z - me.z) / far) * more,
    };
    const free = R.crates.every(
      (box) =>
        Math.abs(at.x - box.x) > box.halfX + 0.45 || Math.abs(at.z - box.z) > box.halfZ + 0.45,
    );
    const inside = Math.abs(at.x) < R.halfX - 0.5 && Math.abs(at.z) < R.halfZ - 0.5;
    return free && inside ? at : lamp;
  }

  private choose(game: LadderLogic, middle: Point): Lamp | undefined {
    const { profile, rng } = this;
    const side = game.sideOf(this.slot);
    const rival = rodPoint(game.ladders[side === 0 ? 1 : 0].rod, 0.5);
    // Gleiche Rechnung für beide am selben Ende: So wollen sie meist zur selben Lampe.
    const cost = (lamp: Lamp) =>
      distance(lamp, middle) +
      (distance(lamp, rival) < distance(lamp, middle) - 1 ? 2.5 * profile.judgement : 0) +
      gaussian(rng) * (1 - profile.judgement) * 0.8;
    const ranked = game.lamps.map((lamp) => ({ lamp, cost: cost(lamp) }));
    return ranked.sort((a, b) => a.cost - b.cost)[0]?.lamp;
  }
}

/** „Leiter tragen“ für die Fairness-Prüfung (`pairHarness`). */
export const LADDER_BOT_ADAPTER = kitBotAdapter(LadderLogic, LadderBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
  },
});

/** Läuft stur auf die nächste Lampe zu, ohne auf Kisten zu achten. */
export const LADDER_INTRUDERS = [
  kitIntruder<LadderLogic>('stur', 'Läuft stur geradeaus', (game, slot) => {
    const at = game.ladders[game.sideOf(slot)].rod[game.endOf(slot)];
    const lamp = [...game.lamps].sort((a, b) => distance(a, at) - distance(b, at))[0];
    if (!lamp) return null;
    const far = distance(lamp, at) || 1;
    return { stick: { x: (lamp.x - at.x) / far, y: (lamp.z - at.z) / far } };
  }),
];
