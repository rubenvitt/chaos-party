/**
 * Bot für Seifenkisten-Hang: schaut je nach Können weit voraus, meidet Ballen und zieht Schanzen
 * vor. Neulinge sehen Ballen spät und lenken ungenau.
 */
import {
  KitBot,
  gaussian,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { SOAPBOX_RULES, SoapboxLogic, type Kart } from './logic.ts';

const R = SOAPBOX_RULES;
const LANES = Array.from({ length: 13 }, (_, n) => ((n - 6) / 6) * (R.halfZ - R.kart.width));

/** Was gerade in Sichtweite liegt. */
interface Ahead extends Pick<SoapboxLogic, 'bales' | 'ramps'> {
  readonly sees: number;
}

export class SoapboxBot extends KitBot<SoapboxLogic> {
  private lane = 0;

  act(game: SoapboxLogic): BotAction | null {
    const me = game.kart(this.slot);
    if (!me || !this.looks()) return null;
    const { profile, rng } = this;
    const sees = 5 + profile.awareness * 11;
    const near = (x: number) => x > me.distance + 0.3 && x < me.distance + sees * 1.3;
    const bales = game.bales.filter(({ x }) => near(x));
    const ramps = game.ramps.filter(({ x }) => near(x));
    const cost = (z: number) =>
      this.danger({ bales, ramps, sees }, me, z) + Math.abs(z - me.z) * 0.3;
    const best = LANES.reduce((a, b) => (cost(b) < cost(a) ? b : a));
    if (best !== this.lane) this.decisions++;
    if (rng.next() < 0.25 + profile.judgement * 0.75) this.lane = best;
    const way = this.lane - me.z - me.vz * 0.12 + gaussian(rng) * profile.aimNoise * 2;
    return { stick: { x: 0.5, y: Math.max(-1, Math.min(1, way * 1.5)) } };
  }

  private danger({ bales, ramps, sees }: Ahead, me: Kart, z: number): number {
    let sum = 0;
    for (const bale of bales) {
      const ahead = bale.x - me.distance;
      if (ahead > sees) continue;
      const side = Math.abs(bale.z - z);
      if (side < R.bale.radius + R.kart.width + 0.12) sum += 10 * (1.15 - ahead / sees);
    }
    for (const ramp of ramps) {
      if (Math.abs(ramp.z - z) < R.ramp.halfZ * 0.8) sum -= 9 * this.profile.judgement;
    }
    return sum;
  }
}

export const SOAPBOX_BOT_ADAPTER = kitBotAdapter(SoapboxLogic, SoapboxBot, {
  apply: (game, slot, { stick }) => {
    if (stick) game.steer(slot, stick.x, stick.y);
  },
});

export const SOAPBOX_INTRUDERS = [
  kitIntruder<SoapboxLogic>('schussfahrt', 'Lenkt nie', () => ({ stick: { x: 1, y: 0 } })),
  kitIntruder<SoapboxLogic>('windschatten', 'Fährt dem Ersten hinterher', (game, slot) => {
    const me = game.kart(slot);
    const lead = game.karts.reduce((a, b) => (b.distance > a.distance ? b : a));
    return { stick: { x: 1, y: me && lead !== me ? Math.sign(lead.z - me.z) : 0 } };
  }),
];
