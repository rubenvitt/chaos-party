/**
 * Bot für die Steinmännchen: sucht die Stelle, an der der Turm am sichersten steht, und lässt los,
 * wenn die Krähe dort ist. Hochkant stellt er nur, wenn es laut Schätzung hält.
 */
import {
  balanceStack,
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  landingY,
  stackTop,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { STEIN_RULES as R, SteinLogic, stoneSize, type Cairn } from './logic.ts';

/** Wie viel Reserve der Turm hat und wie viel höher er wird, wenn der Stein bei `x` losfällt. */
export function outlook(
  game: SteinLogic,
  cairn: Cairn,
  size: { w: number; h: number },
  from: number,
): { slack: number; gain: number } {
  const start = game.crowY(cairn) - size.h;
  let x = from;
  let y: number | null = stackTop(cairn.stones);
  // Zweimal: Je tiefer er fällt, desto weiter treibt ihn der Wind ab.
  for (let round = 0; round < 2 && y !== null; round++) {
    x = from + game.wind * R.drift * Math.sqrt((2 * Math.max(0, start - y)) / R.gravity);
    y = landingY(cairn.stones, x, size.w);
  }
  if (y === null) return { slack: -1, gain: 0 };
  const stones = [...cairn.stones, { ...size, x, y, id: -1, look: 0 }];
  // Der nächste Wind kommt von der anderen Seite: beides muss halten.
  const slack = Math.min(
    balanceStack(stones, game.wind * R.sway).slack,
    balanceStack(stones, -Math.sign(game.wind || 1) * 0.8 * R.sway).slack,
  );
  return { slack, gain: Math.max(0, y + size.h - stackTop(cairn.stones)) };
}

export class SteinBot extends KitBot<SteinLogic> {
  private plan: { at: number; upright: boolean; wind: number } | null = null;

  act(game: SteinLogic): BotAction | null {
    const cairn = game.cairn(this.slot);
    if (!cairn) return null;
    const { held } = cairn;
    if (!held) {
      this.plan = null;
      return null;
    }
    const now = game.clock.time;
    // Dreht der Wind, überlegt er neu.
    if (this.plan && this.plan.wind !== game.wind) this.plan = null;
    this.plan ??= this.think(game, cairn, held.size, now);
    if (held.upright !== this.plan.upright) {
      this.decisions++;
      return { press: ['b'] };
    }
    if (now < this.plan.at) return null;
    this.decisions++;
    this.plan = null;
    return { press: ['a'] };
  }

  /** Vergleicht die nächsten Flecken, auf denen die Krähe stehen bleibt, flach und hochkant. */
  private think(game: SteinLogic, cairn: Cairn, size: number, now: number) {
    const { profile, rng } = this;
    const need = 0.5 + profile.timingSdMs / 700;
    const slip = (gaussian(rng) * profile.timingSdMs) / 1000;
    const from = now + (profile.reactionMs / 1000) * 1.3;
    const first = Math.ceil((from + cairn.phase) / R.flapS) * R.flapS - cairn.phase;
    const firm = game.clock.remainingS > 9 ? 0.6 + profile.judgement * 1.4 : 0;
    let best = { at: first, upright: false, worth: -Infinity };
    for (let n = 0; n < 7; n++) {
      const at = first + n * R.flapS;
      for (const upright of [false, true]) {
        const shape = stoneSize({ size, upright });
        const { gain, slack } = outlook(game, cairn, shape, game.crowX(cairn, at));
        const seen = slack + gaussian(rng) * profile.aimNoise * 0.35;
        const safe = Math.min(1, Math.max(0, (seen - 0.05) / need));
        // Solange noch Zeit ist, zählt ein fester Stand; zum Schluss nur noch die Höhe.
        const worth = safe * gain + Math.min(0.6, seen) * firm - (1 - safe) * 1.5 - n * 0.15;
        if (worth > best.worth) best = { at, upright, worth };
      }
    }
    return { at: best.at + slip, upright: best.upright, wind: game.wind };
  }
}

/** Steinmännchen für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const STEIN_BOT_ADAPTER = kitBotAdapter(SteinLogic, SteinBot, {
  apply: (game, slot, { press }) => {
    if (press?.includes('b')) game.turn(slot);
    if (press?.includes('a')) game.drop(slot);
  },
});

export const STEIN_INTRUDERS = [
  kitIntruder<SteinLogic>('hochkant', 'Stellt jeden Stein hochkant', (game, slot) => {
    const cairn = game.cairn(slot);
    if (!cairn?.held) return null;
    if (!cairn.held.upright) return { press: ['b'] };
    return Math.abs(game.crowX(cairn)) < 0.08 ? { press: ['a'] } : null;
  }),
  kitIntruder<SteinLogic>('flach', 'Legt alles flach in die Mitte', (game, slot) => {
    const cairn = game.cairn(slot);
    return cairn?.held && Math.abs(game.crowX(cairn)) < 0.25 ? { press: ['a'] } : null;
  }),
];
