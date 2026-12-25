/** Prüf-Anbindung der Spiele „Zwei gegen zwei“ (CHAOS-111); Gegenstück zu `soloHarnesses.ts`. */
import { dauerDruecker } from '@chaos-party/minigame-kit';
import { TUG_BOT_ADAPTER, TUG_INTRUDERS } from '../pudding-tauziehen/bot.ts';
import { PUDDING_TAUZIEHEN_INFO } from '../pudding-tauziehen/info.ts';
import { TugLogic } from '../pudding-tauziehen/logic.ts';
import { BARROW_BOT_ADAPTER, BARROW_INTRUDERS } from '../schubkarren-paar/bot.ts';
import { SCHUBKARREN_PAAR_INFO } from '../schubkarren-paar/info.ts';
import { BarrowLogic } from '../schubkarren-paar/logic.ts';
import { VOLLEY_BOT_ADAPTER, VOLLEY_INTRUDERS } from '../melonen-volley/bot.ts';
import { MELONEN_VOLLEY_INFO } from '../melonen-volley/info.ts';
import { VolleyLogic } from '../melonen-volley/logic.ts';
import { SHEET_BOT_ADAPTER, SHEET_INTRUDERS } from '../laken-schleuder/bot.ts';
import { LAKEN_SCHLEUDER_INFO } from '../laken-schleuder/info.ts';
import { SheetLogic } from '../laken-schleuder/logic.ts';
import { BARREL_BOT_ADAPTER, BARREL_INTRUDERS } from '../fass-ins-tor/bot.ts';
import { FASS_INS_TOR_INFO } from '../fass-ins-tor/info.ts';
import { BarrelLogic } from '../fass-ins-tor/logic.ts';
import { PLANK_BOT_ADAPTER, PLANK_INTRUDERS } from '../bretter-bruecke/bot.ts';
import { BRETTER_BRUECKE_INFO } from '../bretter-bruecke/info.ts';
import { PlankLogic } from '../bretter-bruecke/logic.ts';
import { PILLOW_BOT_ADAPTER, PILLOW_INTRUDERS } from '../kissen-fussball/bot.ts';
import { KISSEN_FUSSBALL_INFO } from '../kissen-fussball/info.ts';
import { PillowLogic } from '../kissen-fussball/logic.ts';
import { RELAY_BOT_ADAPTER, RELAY_INTRUDERS } from '../karottenstaffel/bot.ts';
import { KAROTTENSTAFFEL_INFO } from '../karottenstaffel/info.ts';
import { RelayLogic } from '../karottenstaffel/logic.ts';
import { LADDER_BOT_ADAPTER, LADDER_INTRUDERS } from '../leiter-tragen/bot.ts';
import { LEITER_TRAGEN_INFO } from '../leiter-tragen/info.ts';
import { LadderLogic } from '../leiter-tragen/logic.ts';
import { BUCKET_BOT_ADAPTER, BUCKET_INTRUDERS } from '../eimerkette/bot.ts';
import { EIMERKETTE_INFO } from '../eimerkette/info.ts';
import { BucketLogic } from '../eimerkette/logic.ts';
import { pairHarness, type PairHarness } from './pairFairness.ts';

const LIST: readonly PairHarness[] = [
  pairHarness({
    info: PUDDING_TAUZIEHEN_INFO,
    Logic: TugLogic,
    adapter: TUG_BOT_ADAPTER,
    intruders: [dauerDruecker(), ...TUG_INTRUDERS],
  }),
  pairHarness({
    info: SCHUBKARREN_PAAR_INFO,
    Logic: BarrowLogic,
    adapter: BARROW_BOT_ADAPTER,
    intruders: [dauerDruecker(), ...BARROW_INTRUDERS],
  }),
  pairHarness({
    info: MELONEN_VOLLEY_INFO,
    Logic: VolleyLogic,
    adapter: VOLLEY_BOT_ADAPTER,
    intruders: [dauerDruecker(), ...VOLLEY_INTRUDERS],
  }),
  pairHarness({
    info: LAKEN_SCHLEUDER_INFO,
    Logic: SheetLogic,
    adapter: SHEET_BOT_ADAPTER,
    intruders: [dauerDruecker(), ...SHEET_INTRUDERS],
  }),
  pairHarness({
    info: FASS_INS_TOR_INFO,
    Logic: BarrelLogic,
    adapter: BARREL_BOT_ADAPTER,
    intruders: [dauerDruecker(), ...BARREL_INTRUDERS],
  }),
  pairHarness({
    info: BRETTER_BRUECKE_INFO,
    Logic: PlankLogic,
    adapter: PLANK_BOT_ADAPTER,
    intruders: [dauerDruecker(), ...PLANK_INTRUDERS],
  }),
  pairHarness({
    info: KISSEN_FUSSBALL_INFO,
    Logic: PillowLogic,
    adapter: PILLOW_BOT_ADAPTER,
    intruders: [dauerDruecker(), ...PILLOW_INTRUDERS],
  }),
  pairHarness({
    info: KAROTTENSTAFFEL_INFO,
    Logic: RelayLogic,
    adapter: RELAY_BOT_ADAPTER,
    intruders: [dauerDruecker(), ...RELAY_INTRUDERS],
  }),
  pairHarness({
    info: LEITER_TRAGEN_INFO,
    Logic: LadderLogic,
    adapter: LADDER_BOT_ADAPTER,
    intruders: [dauerDruecker(), ...LADDER_INTRUDERS],
    // Die Wege um die Kisten zu rechnen dauert, deshalb weniger Partien in der CI.
    ciSeeds: 40,
  }),
  pairHarness({
    info: EIMERKETTE_INFO,
    Logic: BucketLogic,
    adapter: BUCKET_BOT_ADAPTER,
    intruders: [dauerDruecker(), ...BUCKET_INTRUDERS],
  }),
];

export const PAIR_HARNESSES: Readonly<Record<string, PairHarness>> = Object.fromEntries(
  LIST.map((harness) => [harness.id, harness]),
);
