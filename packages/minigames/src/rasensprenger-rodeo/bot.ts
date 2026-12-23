/**
 * Bot für Rasensprenger-Rodeo: sieht Düse, Drehsinn, Tempo und Länge, nicht den Plan. Er schaut
 * alle paar Schritte hin (Reaktionszeit) und läuft zum Nachbarpunkt, den der nächste Strahl am
 * spätesten erreicht – gern dicht hinter einem Strahl (Rodeo-Bonus).
 */
import {
  KitBot,
  kitBotAdapter,
  kitIntruder,
  noisyStick,
  timeToSweep,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { RODEO_RULES, RodeoLogic, jetHits, type Sprinkler } from './logic.ts';

/** So weit schaut der Bot voraus (s); sicherer wird es nicht. */
const HORIZON_S = 2.5;
const DIRECTIONS = 12;
const RIDE = { safeS: 0.8, bonus: 0.8 } as const;
const { bodyRadius, radius, speed, thrill } = RODEO_RULES;

/** Zeit, bis der Strahl von `sprinkler` den Punkt erreicht (∞ = außer Reichweite). */
function timeToJet(sprinkler: Sprinkler, x: number, z: number, now: number): number {
  if (sprinkler.phase === 'idle') return Infinity;
  const wait = Math.max(0, sprinkler.sprayAt - now);
  return wait + timeToSweep(sprinkler, { x, z }, bodyRadius + 0.2, bodyRadius + 0.5);
}

export class RodeoBot extends KitBot<RodeoLogic> {
  private readonly thinkSteps = Math.max(3, Math.round((this.profile.reactionMs / 1000) * 30));
  private step = 0;

  act(game: RodeoLogic): BotAction | null {
    const me = game.runner(this.slot);
    const now = game.clock.time;
    if (!me || me.hearts <= 0 || this.step++ % this.thinkSteps !== 0) return null;
    const known = game.sprinklers.filter((sprinkler) => {
      // Aufmerksame bemerken die Vorwarnung, alle anderen spätestens den Strahl.
      const id = sprinkler.serial * 8 + sprinkler.index;
      this.senses.see(id, now);
      this.senses.see(id + 4, sprinkler.sprayAt);
      return this.senses.noticed(id, now, true) || this.senses.noticed(id + 4, now);
    });
    if (this.rng.next() < this.profile.lapse) return null;
    const step = speed * 0.45;
    const spots = [{ x: me.x, z: me.z, angle: null as number | null }];
    for (let index = 0; index < DIRECTIONS; index++) {
      const angle = (index / DIRECTIONS) * Math.PI * 2;
      const spot = { x: me.x + Math.cos(angle) * step, z: me.z + Math.sin(angle) * step, angle };
      if (Math.hypot(spot.x, spot.z) < radius - bodyRadius) spots.push(spot);
    }
    const rated = spots
      .map((spot) => {
        const mid = { x: (spot.x + me.x) / 2, z: (spot.z + me.z) / 2 };
        const safety = Math.min(
          HORIZON_S,
          ...known.map((s) => timeToJet(s, spot.x, spot.z, now)),
          ...known.map((s) => timeToJet(s, mid.x, mid.z, now) + 0.15),
        );
        const ride = safety > RIDE.safeS && known.some((s) => jetHits(s, spot, thrill));
        // Lieber nicht an den Rand und nicht unnötig laufen.
        const edge = Math.max(0, Math.hypot(spot.x, spot.z) - (radius - 1.4));
        const value = safety + (ride ? RIDE.bonus : 0) - edge * 0.3;
        return { spot, value: value - (spot.angle === null ? 0 : 0.05) };
      })
      .sort((a, b) => b.value - a.value);
    const good = this.rng.next() < this.profile.judgement;
    const choice = rated[good ? 0 : Math.floor(this.rng.next() * Math.min(2, rated.length))];
    if (!choice) return null;
    this.decisions++;
    const { angle } = choice.spot;
    return { stick: angle === null ? { x: 0, y: 0 } : noisyStick(angle, this.profile, this.rng) };
  }
}

/** Rasensprenger-Rodeo für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const RODEO_BOT_ADAPTER = kitBotAdapter(RodeoLogic, RodeoBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
  },
});

/** Störer für den Eindringling-Test (`kitHarness`): Stillsteher und Randläufer. */
export const RODEO_INTRUDERS = [
  kitIntruder<RodeoLogic>('still', 'Stillsteher', () => ({ stick: { x: 0, y: 0 } })),
  kitIntruder<RodeoLogic>('rand', 'Randläufer (im Kreis am Rand)', (game, slot) => {
    const { x, z } = game.runner(slot) ?? { x: 0, z: 0 };
    const a = Math.atan2(z, x);
    const out = Math.hypot(x, z) < radius - 0.8 ? 1 : 0;
    return {
      stick: { x: -Math.sin(a) + out * Math.cos(a), y: Math.cos(a) + out * Math.sin(a) },
    };
  }),
];
