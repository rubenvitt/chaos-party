/**
 * Bot für Magnet-Mäuse: fährt zur dichtesten Schraubengruppe in der Nähe. Kommt eine beladene
 * Maus in Reichweite, polt er nach seiner Reaktionszeit um; gutes Urteil wartet dafür auf
 * lohnende Beute und bleibt mit viel Last auf Abstand, solange der eigene Magnet abklingt.
 */
import {
  KitBot,
  distance,
  kitBotAdapter,
  kitIntruder,
  stickTo,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { MAGNET_RULES as R, MagnetLogic, type Mouse } from './logic.ts';

export class MagnetBot extends KitBot<MagnetLogic> {
  /** Seit wann die Maus mit diesem Slot in Reichweite ist (Kennung für die Wahrnehmung). */
  private readonly near = new Map<number, number>();

  act(game: MagnetLogic): BotAction | null {
    const me = game.mouse(this.slot);
    if (!me || !this.looks()) return null;
    const now = game.clock.time;
    const press = this.wantsPulse(game, me, now) ? (['a'] as const) : [];
    const smart = this.rng.next() < this.profile.judgement;
    const mine = game.load(me.slot);
    const threat = game.mice.find(
      (m) => m !== me && now >= m.pulseReadyAt - 0.3 && distance(m, me) < R.pulseRadius + 0.6,
    );
    if (smart && threat && mine >= 4 && now < me.pulseReadyAt) {
      const away = { x: 2 * me.x - threat.x, z: 2 * me.z - threat.z };
      return { press, stick: stickTo(me, away, this.profile, this.rng, 0) };
    }
    const free = game.screws.filter((screw) => {
      if (screw.owner !== null) return false;
      const id = screw.id * 1000 + Math.floor(screw.freeSince * 10);
      this.senses.see(id, now);
      return this.senses.noticed(id, now);
    });
    const goals = free
      .map((screw) => {
        const group = free.filter((other) => distance(other, screw) < R.pullRadius).length;
        const rival = game.mice.some((m) => m !== me && distance(m, screw) < distance(me, screw));
        return { x: screw.x, z: screw.z, worth: group / (distance(me, screw) + (rival ? 3 : 1)) };
      })
      .sort((a, b) => b.worth - a.worth);
    // Wer jagt, fährt der vollsten Maus hinterher, sobald der Stoß bereit ist.
    const rich = game.mice
      .filter((m) => m !== me && game.load(m.slot) >= 5)
      .sort((a, b) => game.load(b.slot) - game.load(a.slot))[0];
    const hunts = rich && now >= me.pulseReadyAt - 0.5 && distance(rich, me) < 5;
    const chance = 0.3 + (this.profile.mischief ?? 0) / 2;
    this.decisions++;
    if (hunts && smart && this.rng.next() < chance) {
      return { press, stick: stickTo(me, rich, this.profile, this.rng, 0) };
    }
    const goal = goals[smart ? 0 : Math.floor(this.rng.next() * Math.min(4, goals.length))];
    return { press, stick: stickTo(me, goal ?? { x: 0, z: 0 }, this.profile, this.rng, 0.3) };
  }

  private wantsPulse(game: MagnetLogic, me: Mouse, now: number): boolean {
    let loot = 0;
    for (const other of game.mice) {
      if (other === me) continue;
      if (distance(other, me) > R.pulseRadius - 0.1) {
        this.near.delete(other.slot);
        continue;
      }
      const id = this.near.get(other.slot) ?? -(Math.floor(now * 60) * 10 + other.slot);
      this.near.set(other.slot, id);
      this.senses.see(id, now);
      if (this.senses.noticed(id, now) && !game.pulsing(other)) loot += game.load(other.slot);
    }
    if (now < me.pulseReadyAt || loot === 0 || this.rng.next() < this.profile.lapse) return false;
    return loot >= 4 || this.rng.next() > this.profile.judgement;
  }
}

/** Magnet-Mäuse für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const MAGNET_BOT_ADAPTER = kitBotAdapter(MagnetLogic, MagnetBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('a')) game.pulse(slot);
  },
});

/** Störer: jagt nur die vollste Maus und stößt sie an. */
export const MAGNET_INTRUDERS = [
  kitIntruder<MagnetLogic>('jaeger', 'Mäusejäger', (game, slot) => {
    const me = game.mouse(slot);
    const others = game.mice.filter((mouse) => mouse.slot !== slot);
    const rich = others.sort((a, b) => game.load(b.slot) - game.load(a.slot))[0];
    if (!me || !rich) return null;
    const gap = Math.max(0.01, distance(me, rich));
    const stick = { x: (rich.x - me.x) / gap, y: (rich.z - me.z) / gap };
    return { stick, press: gap < R.pulseRadius ? ['a'] : [] };
  }),
];
