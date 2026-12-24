/**
 * Eingabelatenz in Takt-Spielen (CHAOS-97, ADR-010): Drei gleich starke Bots, einer davon mit
 * 100 ms langsamerer Leitung. Mit Ausgleich (`LagTrim`) bleibt er im Rennen, ohne nicht. Das
 * beweist nichts über echte Geräte; die misst die Gerätecheckliste.
 */
import {
  BOT_PROFILES,
  LagTrim,
  runBotMatch,
  type BotAction,
  type BotMatchAdapter,
} from '@chaos-party/minigame-kit';
import type { MinigameInfo } from '@chaos-party/minigame-sdk';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SCHANZE_BOT_ADAPTER } from '../eichhoernchen-schanze/bot.ts';
import { EICHHOERNCHEN_SCHANZE_INFO } from '../eichhoernchen-schanze/info.ts';
import { FROSCH_BOT_ADAPTER } from '../frosch-chor/bot.ts';
import { FROSCH_CHOR_INFO } from '../frosch-chor/info.ts';
import { GLOCKEN_BOT_ADAPTER } from '../glockenspiel-kette/bot.ts';
import { GLOCKENSPIEL_KETTE_INFO } from '../glockenspiel-kette/info.ts';
import { KANU_BOT_ADAPTER } from '../kanu-paddel/bot.ts';
import { KANU_PADDEL_INFO } from '../kanu-paddel/info.ts';
import { RAUPEN_BOT_ADAPTER } from '../raupen-metronom/bot.ts';
import { RAUPEN_METRONOM_INFO } from '../raupen-metronom/info.ts';
import { SEIL_BOT_ADAPTER } from '../schlangen-seilspringen/bot.ts';
import { SCHLANGEN_SEILSPRINGEN_INFO } from '../schlangen-seilspringen/info.ts';
import { SPECHT_BOT_ADAPTER } from '../specht-trommel/bot.ts';
import { SPECHT_TROMMEL_INFO } from '../specht-trommel/info.ts';
import { LEINE_BOT_ADAPTER } from '../waescheleine/bot.ts';
import { WAESCHELEINE_INFO } from '../waescheleine/info.ts';
import { ZWOELF_BOT_ADAPTER } from '../zwoelf-uhr-stopp/bot.ts';
import { ZWOELF_UHR_STOPP_INFO } from '../zwoelf-uhr-stopp/info.ts';

/** 100 ms bei 60 Schritten je Sekunde. */
const DELAY_STEPS = 6;
const SEEDS = 150;
/** Anteil am fairen Drittel, den der langsame Platz mindestens behält. */
const MIN_FACTOR = 0.4;

/** Wie oft gewinnt der verzögerte Platz, gemessen am fairen Drittel (1 = kein Nachteil)? */
function slowSeatFactor<G>(info: MinigameInfo, adapter: BotMatchAdapter<G>): number {
  let wins = 0;
  for (let seed = 1; seed <= SEEDS; seed++) {
    const seat = seed % 3;
    const delayed: BotMatchAdapter<G> = {
      ...adapter,
      bot: (slot, profile, rng) => {
        const bot = adapter.bot(slot, profile, rng);
        if (slot - 1 !== seat) return bot;
        const queue: { readonly at: number; readonly action: BotAction }[] = [];
        let step = 0;
        return {
          slot,
          profile,
          act: (game) => {
            const action = bot.act(game);
            step++;
            if (action) queue.push({ at: step + DELAY_STEPS, action });
            return (queue[0]?.at ?? Infinity) <= step ? (queue.shift()?.action ?? null) : null;
          },
        };
      },
    };
    const { normal } = BOT_PROFILES;
    const { scores } = runBotMatch(delayed, seed, [normal, normal, normal], info.durationMs);
    const best = Math.max(...scores);
    if (scores[seat] === best) wins += 1 / scores.filter((score) => score === best).length;
  }
  return (wins / SEEDS) * 3;
}

const GAMES: readonly (readonly [string, () => number])[] = [
  ['Specht-Trommel', () => slowSeatFactor(SPECHT_TROMMEL_INFO, SPECHT_BOT_ADAPTER)],
  ['Frosch-Chor', () => slowSeatFactor(FROSCH_CHOR_INFO, FROSCH_BOT_ADAPTER)],
  ['Seilspringen', () => slowSeatFactor(SCHLANGEN_SEILSPRINGEN_INFO, SEIL_BOT_ADAPTER)],
  ['Wäscheleine', () => slowSeatFactor(WAESCHELEINE_INFO, LEINE_BOT_ADAPTER)],
  ['Raupen-Metronom', () => slowSeatFactor(RAUPEN_METRONOM_INFO, RAUPEN_BOT_ADAPTER)],
  ['Zwölf-Uhr-Stopp', () => slowSeatFactor(ZWOELF_UHR_STOPP_INFO, ZWOELF_BOT_ADAPTER)],
  ['Glockenspiel-Kette', () => slowSeatFactor(GLOCKENSPIEL_KETTE_INFO, GLOCKEN_BOT_ADAPTER)],
  ['Kanu-Paddel', () => slowSeatFactor(KANU_PADDEL_INFO, KANU_BOT_ADAPTER)],
  ['Eichhörnchen-Schanze', () => slowSeatFactor(EICHHOERNCHEN_SCHANZE_INFO, SCHANZE_BOT_ADAPTER)],
];

describe('Eingabelatenz in Takt-Spielen', () => {
  afterEach(() => vi.restoreAllMocks());

  it.each(GAMES)('%s: 100 ms langsamere Leitung bleibt im Rennen', (_name, factor) => {
    expect(factor()).toBeGreaterThan(MIN_FACTOR);
  });

  it('ohne Ausgleich wäre dieselbe Leitung chancenlos (Gegenprobe)', () => {
    vi.spyOn(LagTrim.prototype, 'learn').mockImplementation(() => undefined);
    expect(slowSeatFactor(SPECHT_TROMMEL_INFO, SPECHT_BOT_ADAPTER)).toBeLessThan(0.2);
  });
});
