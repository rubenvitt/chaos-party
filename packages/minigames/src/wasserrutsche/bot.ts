/**
 * Bot für Wasserrutsche: schätzt vor jeder Kurve, wie schnell er sein darf, bremst vorher und lehnt
 * sich dagegen. Schwache Bots schauen zu spät und schätzen grob.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { RUTSCH_RULES, RutschLogic } from './logic.ts';

const R = RUTSCH_RULES;

export class RutschBot extends KitBot<RutschLogic> {
  /** Wie er die nächste Kurve einschätzt, einmal je Kurve. */
  private guess = { from: -1, factor: 1 };

  act(game: RutschLogic): BotAction | null {
    const me = game.slider(this.slot);
    if (!me || game.isOut(me) || !this.looks()) return null;
    const { profile, rng } = this;
    const sees = me.distance + me.speed * (0.25 + profile.awareness * 0.75);
    const here = game.sectionAt(me.distance);
    const next = game.sections.find(({ from, kind }) => kind === 'kurve' && from > me.distance);
    const curve = here?.kind === 'kurve' ? here : next && next.from < sees ? next : null;
    const inside = curve !== null && curve === here;
    if (!curve) return { stick: { x: 0, y: 1 } };
    if (this.guess.from !== curve.from) {
      this.decisions++;
      const factor = 1 + gaussian(rng) * 0.3 * (1.1 - profile.judgement);
      this.guess = { from: curve.from, factor };
    }
    // Schnellstes Tempo, bei dem ihn die Kurve mit vollem Gegenlehnen noch drin hält.
    const room = 0.85 + R.lean;
    const safe = R.speed.sit * Math.sqrt(room / (Math.abs(curve.bend) * R.push));
    const want = safe * this.guess.factor;
    const y = want > R.speed.sit ? (want - R.speed.sit) / (R.speed.lie - R.speed.sit) : -1;
    const side = Math.sign(curve.bend);
    const level = game.pushAt(Math.abs(curve.bend), me.speed);
    // Nur so viel lehnen, dass er das Spritzwasser am Rand noch mitnimmt.
    const x = inside ? -side * Math.max(0, Math.min(1, (level - 0.55) / R.lean)) : 0;
    const slip = gaussian(rng) * profile.aimNoise * 0.4;
    return { stick: { x: Math.max(-1, Math.min(1, x + slip)), y: Math.min(1, y) } };
  }
}

/** Wasserrutsche für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const RUTSCH_BOT_ADAPTER = kitBotAdapter(RutschLogic, RutschBot, {
  apply: (game, slot, { stick }) => {
    if (stick) game.steer(slot, stick.x, stick.y);
  },
});

export const RUTSCH_INTRUDERS = [
  kitIntruder<RutschLogic>('lieger', 'Liegt immer flach und lenkt nie', () => ({
    stick: { x: 0, y: 1 },
  })),
  kitIntruder<RutschLogic>('angsthase', 'Bremst in jeder Kurve voll', (game, slot) => {
    const me = game.slider(slot);
    const soon = me && game.sectionAt(me.distance + 6);
    return { stick: { x: 0, y: soon?.kind === 'kurve' ? -1 : 0.3 } };
  }),
];
