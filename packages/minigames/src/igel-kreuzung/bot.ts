/**
 * Bot für Igel-Kreuzung: rechnet für mehrere Richtungen durch, wie viele bemerkte Äpfel eine Rolle
 * träfe, und rollt los, wenn es sich lohnt. Gutes Urteil wartet auf zwei Äpfel. Dazwischen weicht
 * er Igeln aus und stellt sich in die Lücken zwischen den Wegen.
 */
import {
  KitBot,
  isStunned,
  kitBotAdapter,
  kitIntruder,
  noisyStick,
  spotsAround,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { IGEL_RULES as R, IgelLogic, type Hedgehog, type Tumbler } from './logic.ts';

const FIELD = { kind: 'rect', halfX: R.halfX, halfZ: R.halfZ } as const;
const DIRECTIONS = 16;

export class IgelBot extends KitBot<IgelLogic> {
  act(game: IgelLogic): BotAction | null {
    const me = game.tumbler(this.slot);
    const now = game.clock.time;
    if (!me || isStunned(me, now) || game.isRolling(me) || !this.looks()) return null;
    const known = game.hedgehogs.filter((hedgehog) => {
      this.senses.see(hedgehog.id, hedgehog.bornAt + 0.3);
      this.senses.see(-hedgehog.id, hedgehog.bornAt + 1);
      return this.senses.noticed(hedgehog.id, now, true) || this.senses.noticed(-hedgehog.id, now);
    });
    if (this.rng.next() < this.profile.lapse) return null;
    const good = this.rng.next() < this.profile.judgement;
    this.decisions++;
    if (now >= me.rollReadyAt) {
      const roll = this.bestRoll(known, me);
      const worth = good && !game.clock.finale ? 2 : 1;
      if (roll.apples >= worth || (roll.apples > 0 && this.rng.next() < 0.3)) {
        return { stick: noisyStick(roll.angle, this.profile, this.rng), press: ['a'] };
      }
    }
    return { stick: this.dodge(known, me, good) };
  }

  /** Richtung mit den meisten Äpfeln (Igel laufen weiter, während man rollt). */
  private bestRoll(known: readonly Hedgehog[], me: Tumbler): { angle: number; apples: number } {
    let best = { angle: 0, apples: 0 };
    for (let n = 0; n < DIRECTIONS; n++) {
      const angle = (n / DIRECTIONS) * Math.PI * 2;
      const hit = new Set<number>();
      for (let t = 0.05; t < R.rollS; t += 0.07) {
        const x = me.x + Math.cos(angle) * R.rollSpeed * t;
        const z = me.z + Math.sin(angle) * R.rollSpeed * t;
        if (Math.abs(x) > R.halfX || Math.abs(z) > R.halfZ) break;
        for (const h of known) {
          if (!h.apple) continue;
          if (Math.hypot(h.x + h.dir * h.speed * t - x, h.z - z) < 0.95) hit.add(h.id);
        }
      }
      if (hit.size > best.apples) best = { angle, apples: hit.size };
    }
    return best;
  }

  private dodge(known: readonly Hedgehog[], me: Tumbler, good: boolean) {
    const rated = spotsAround(me, 1, FIELD, 8)
      .map((spot, index) => {
        let danger = index === 0 ? 0 : 0.1;
        for (const h of known) {
          for (const t of [0.1, 0.3, 0.6, 0.9]) {
            const p = Math.min(1, (t * R.speed) / 1);
            const at = { x: me.x + (spot.x - me.x) * p, z: me.z + (spot.z - me.z) * p };
            const d = Math.hypot(h.x + h.dir * h.speed * t - at.x, h.z - at.z);
            if (d < 1.05) danger += 3 - t;
          }
        }
        // Zur Feldmitte hin gibt es mehr Igel in Reichweite.
        return { spot, danger: danger + Math.abs(spot.x) * 0.04 + Math.abs(spot.z) * 0.06 };
      })
      .sort((a, b) => a.danger - b.danger);
    const pick = rated[good ? 0 : Math.floor(this.rng.next() * 3)]?.spot ?? me;
    const [dx, dz] = [pick.x - me.x, pick.z - me.z];
    if (Math.hypot(dx, dz) < 0.1) return { x: 0, y: 0 };
    return noisyStick(Math.atan2(dz, dx), this.profile, this.rng);
  }
}

/** Igel-Kreuzung für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const IGEL_BOT_ADAPTER = kitBotAdapter(IgelLogic, IgelBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('a')) game.roll(slot);
  },
});

/** Störer: bleibt stehen und rollt nie. */
export const IGEL_INTRUDERS = [
  kitIntruder<IgelLogic>('fussgaenger', 'Fußgänger (rollt nie)', (game, _slot, normal) => {
    const stick = normal.act(game)?.stick;
    return stick ? { stick } : null;
  }),
];
